import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {TransientSignalHolder} from 'resource:///org/gnome/shell/misc/signalTracker.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {State, Urgency} from 'resource:///org/gnome/shell/ui/messageTray.js';

// Observe the current Shell banner, never the full notification list. GNOME keeps
// ownership of queueing, acknowledgement, sound, actions and history.
export class NotificationPreview {
    constructor(pill, available, changed) {
        this._pill = pill;
        this._available = available;
        this._changed = changed;
        this._tray = Main.messageTray;
        this._tray.connectObject('notify::visible', () => this._sync(), this);
        pill.connectObject('notify::mapped', () => {
            if (!pill.mapped)
                this._release();
        }, this);
    }

    _sync() {
        const tray = this._tray;
        if (!tray.visible) {
            this._release();
            return;
        }

        const banner = tray._banner;
        const notification = banner?.notification;
        if (!notification || !banner.visible || banner.expanded || this._banner ||
            !this._available() || !this._pill.mapped || !this._pill.get_paint_opacity() ||
            !Main.sessionMode.hasNotifications || Main.sessionMode.isLocked ||
            typeof tray._expandActiveNotification !== 'function' ||
            typeof tray._expireNotification !== 'function' ||
            typeof tray._updateNotificationTimeout !== 'function')
            return;

        const {source} = notification;
        const {policy} = source;
        if (notification.urgency !== Urgency.NORMAL || notification.forFeedback ||
            !policy.enable || !policy.showBanners || policy.forceExpanded)
            return;

        this._banner = banner;
        this._signals = new TransientSignalHolder(this._pill);
        banner.connectObject(
            'destroy', () => this._bannerDestroyed(),
            'notify::title', () => this._changed(),
            'expanded', () => this._reveal(),
            this._signals);
        source.connectObject(
            'destroy', () => this._release(false),
            'notify::title', () => this._changed(),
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
        this._changed();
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
        if (!banner?.notification)
            return null;

        const {source} = banner.notification;
        const app = source.title?.trim();
        const title = banner.title?.replace(/\s+/g, ' ').trim();
        return {
            mode: 'notification',
            icon: 'preferences-system-notifications-symbolic',
            text: app && title && app !== title ? `${app} · ${title}` : title || app || 'Notification',
            expanded: banner.expanded,
        };
    }

    toggle() {
        if (!this._banner || this._tray._notificationState === State.HIDING)
            return;
        if (this._banner.expanded)
            this.expire();
        else
            this._tray._expandActiveNotification();
    }

    _reveal() {
        const banner = this._banner;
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
            translation_y: 0, opacity: 255, duration: 170,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        });
        // Give someone who clicked near the end of the timeout time to read it.
        this._tray._updateNotificationTimeout(6000);
        this._changed();
    }

    expire() {
        const banner = this._banner;
        if (!banner)
            return;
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
        this._signals.destroy();
        this._signals = null;
        if (restore) {
            banner.remove_style_class_name('panelark-banner');
            banner.show();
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
    }
}
