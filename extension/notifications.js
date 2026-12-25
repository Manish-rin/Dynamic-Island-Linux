import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {TransientSignalHolder} from 'resource:///org/gnome/shell/misc/signalTracker.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {ANIMATION_TIME, State, Urgency} from 'resource:///org/gnome/shell/ui/messageTray.js';
import {Inbox} from './inbox.js';

// Observe the current Shell banner, never the full notification list. GNOME keeps
// ownership of queueing, acknowledgement, sound, actions and history.
export class NotificationPreview {
    constructor(pill, available, changed, settings, motion) {
        this._settings = settings;
        this._pill = pill;
        this._available = available;
        this._changed = changed;
        this._tray = Main.messageTray;
        this.inbox = new Inbox(pill, settings, this, motion);
        this._tray.connectObject('notify::visible', () => this._sync(), this);
        pill.connectObject('notify::mapped', () => {
            if (!pill.mapped && !this._private && !this.keepInFullscreen())
                this._release();
        }, this);
    }

    keepInFullscreen() {
        return this.inbox.current && Main.layoutManager.primaryMonitor?.inFullscreen &&
            !this._settings.get_boolean('hide-fullscreen') && !Main.overview.visible &&
            !Main.sessionMode.isLocked && Main.sessionMode.hasNotifications;
    }

    _sync() {
        const tray = this._tray;
        if (!tray.visible) {
            this._release();
            return;
        }

        const banner = tray._banner;
        if (this.inbox.current)
            this.inbox.close(true);
        const notification = banner?.notification;
        if (!notification || !banner.visible || banner.expanded || this._banner ||
            !Main.sessionMode.hasNotifications || Main.sessionMode.isLocked ||
            typeof tray._expandActiveNotification !== 'function' ||
            typeof tray._expireNotification !== 'function' ||
            typeof tray._updateNotificationTimeout !== 'function')
            return;

        const {source} = notification;
        const {policy} = source;
        const presenting = this._settings.get_boolean('presentation');
        if (notification.urgency !== Urgency.NORMAL || notification.forFeedback)
            return;
        if (!presenting && (!this._available() || !this._pill.mapped || !this._pill.get_paint_opacity() ||
            !policy.enable || !policy.showBanners || policy.forceExpanded || !this._eligible(source)))
            return;

        this._private = presenting;
        this._banner = banner;
        this._signals = new TransientSignalHolder(this._pill);
        banner.connectObject(
            'destroy', () => this._bannerDestroyed(),
            'notify::title', () => {
                if (!banner.expanded && !this.inbox.current)
                    this._schedule();
                this._changed();
            },
            'expanded', () => this._reveal(),
            this._signals);
        source.connectObject(
            'destroy', () => this._release(false),
            'notify::title', () => this.configure(),
            this._signals);
        const checkPriority = () => {
            if (notification.urgency !== Urgency.NORMAL || notification.forFeedback)
                this._release();
        };
        notification.connectObject(
            'destroy', () => this._release(false),
            'notify::urgency', checkPriority,
            'notify::for-feedback', checkPriority,
            this._signals);
        policy.connectObject('notify', () => {
            if (!policy.enable || !policy.showBanners)
                this.expire();
            else if (policy.forceExpanded)
                this._release();
        }, this._signals);

        // Hide only this banner's contents. The tray still runs its normal
        // animation and expiry callbacks, including for transient notifications.
        banner.hide();
        if (!presenting)
            this.inbox.remember(notification);
        if (!presenting && this._settings.get_boolean('auto-expand'))
            this._showCard();
        else
            this._schedule();
        this._changed();
    }

    _showCard() {
        this._cancelTimeout();
        this.inbox.show(this._banner.notification);
        if (!this.inbox.current) {
            this._release();
            return;
        }
        // The card owns the reading timer. Shell starts its own timer after
        // the entry animation, so defer that timer until the card closes.
        this._extend = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, ANIMATION_TIME + 100, () => {
            this._extend = 0;
            if (this.inbox.current)
                this._tray._updateNotificationTimeout(3600000);
        });
    }

    _eligible(source) {
        const excluded = this._settings.get_string('excluded-apps').split(',')
            .map(name => name.trim().toLowerCase()).filter(Boolean);
        return this._settings.get_boolean('notifications') &&
            !excluded.includes(source.title?.trim().toLowerCase());
    }

    configure(key) {
        if (key === 'hide-fullscreen' && Main.layoutManager.primaryMonitor?.inFullscreen &&
            this._settings.get_boolean(key))
            this.expire(true);
        this.inbox.configure();
        if (!this._banner)
            return;
        if (this._private || this._settings.get_boolean('presentation')) {
            this._banner.hide();
            this.expire();
        } else if (!this._eligible(this._banner.notification.source)) {
            this._release();
        } else if (!this._banner.expanded && !this.inbox.current &&
            this._settings.get_boolean('auto-expand')) {
            this._showCard();
        } else if (!this._banner.expanded && (!this.inbox.current || key === 'auto-expand')) {
            this.inbox.close(true);
            this._schedule();
            if (!this._timeout && this._tray._notificationState === State.SHOWN)
                this._tray._showNotificationCompleted();
        }
    }

    _cancelTimeout() {
        if (this._timeout)
            GLib.Source.remove(this._timeout);
        if (this._extend)
            GLib.Source.remove(this._extend);
        this._timeout = this._extend = 0;
    }

    _schedule() {
        this._cancelTimeout();
        const ms = this._private ? 1 : this._settings.get_uint('preview-seconds') * 1000;
        // Shell installs its standard timeout after the entrance animation.
        // A custom duration can be longer as well as shorter than that timer.
        if (ms > ANIMATION_TIME + 100) {
            this._extend = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, ANIMATION_TIME + 100, () => {
                this._extend = 0;
                if (this._tray._notificationState === State.SHOWN)
                    this._tray._updateNotificationTimeout(ms);
            });
        }
        this._timeout = ms ? GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timeout = 0;
            this.expire();
        }) : 0;
    }

    _bannerDestroyed() {
        this._release(false);
        // With no hide animation (e.g. an app withdraws its banner), Shell 50
        // finishes destruction inside _updateState and skips its nested call.
        // Let the tray recheck its own queue once that call has returned.
        const tray = this._tray;
        if (!tray.queueCount || !tray._updatingState || this._queueIdle)
            return;
        this._queueIdle = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._queueIdle = 0;
            if (tray.queueCount && tray._notificationState === State.HIDDEN)
                tray._updateState();
            return GLib.SOURCE_REMOVE;
        });
    }

    get status() {
        const banner = this._banner;
        if (!banner?.notification || this._private)
            return null;

        const {source} = banner.notification;
        const app = source.title?.trim();
        const title = banner.title?.replace(/\s+/g, ' ').trim();
        const style = this._settings.get_uint('preview-style');
        const text = app && title && app !== title ? `${app} · ${title}` : title || app || 'Notification';
        return {
            mode: 'notification',
            icon: 'preferences-system-notifications-symbolic',
            text: style === 2 ? 'Notification' : style === 1 ? app || 'Notification' : text,
            expanded: banner.expanded || !!this.inbox.current,
        };
    }

    toggle() {
        if (!this._banner || this._tray._notificationState === State.HIDING)
            return;
        if (this._banner.expanded || this.inbox.current)
            this.expire();
        else {
            this._showCard();
            if (this.inbox.current)
                this.inbox.card.open.grab_key_focus();
        }
        this._changed();
    }

    _reveal() {
        const banner = this._banner;
        if (this._private)
            return;
        this.inbox.close(true);
        this._cancelTimeout();
        // GNOME focuses the container when the app supplies no action buttons.
        banner.get_parent().connectObject('key-press-event', (_actor, event) => {
            if (event.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this.expire();
            return Clutter.EVENT_STOP;
        }, this._signals);
        banner.add_style_class_name('panelark-banner');
        banner.show();
        banner.translation_y = -8;
        banner.opacity = 0;
        banner.ease({
            translation_y: 0, opacity: 255, duration: this._settings.get_uint('animation-ms'),
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        });
        // Give someone who clicked near the end of the timeout time to read it.
        this._tray._updateNotificationTimeout(this._settings.get_uint('expanded-seconds') * 1000);
        this._changed();
    }

    expire(immediate = false) {
        if (this.inbox.current)
            this.inbox.close(immediate);
        const banner = this._banner;
        if (!banner)
            return;
        this._tray._updateNotificationTimeout(0);
        this._tray._expireNotification();
        // With animations off, the tray can already be showing the next item.
        if (this._banner === banner)
            this._release(false);
    }

    _release(restore = true) {
        const banner = this._banner;
        if (!banner)
            return;
        this._banner = null;
        if (this.inbox.current)
            this.inbox.close(true);
        this.inbox.refresh();
        this._cancelTimeout();
        this._private = false;
        this._signals.destroy();
        this._signals = null;
        if (restore) {
            banner.remove_style_class_name('panelark-banner');
            banner.show();
            if (this._tray._notificationState === State.SHOWN)
                this._tray._showNotificationCompleted();
        }
        this._changed();
    }

    destroy() {
        if (this._queueIdle)
            GLib.Source.remove(this._queueIdle);
        this._tray.disconnectObject(this);
        this._pill.disconnectObject(this);
        this._changed = () => {};
        this._release();
        this.inbox.destroy();
    }
}
