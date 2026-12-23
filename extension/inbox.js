import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import {TransientSignalHolder} from 'resource:///org/gnome/shell/misc/signalTracker.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Urgency} from 'resource:///org/gnome/shell/ui/messageTray.js';
import {MessageCard, notificationColor} from './card.js';

// Hold only references to live Shell notifications. The tray remains the owner
// of the original notification, actions, history and the queue.
export class Inbox {
    constructor(pill, settings, owner) {
        this._owner = owner;
        this._settings = settings;
        this._pill = pill;
        this._pending = new Map();
        this._desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._desktop.connectObject('changed::show-banners', () => {
            if (!this._desktop.get_boolean('show-banners'))
                this._owner.expire(true);
            this.configure();
        }, this);
        this.badge = new St.Button({visible: false, can_focus: true,
            style_class: 'pa-count', y_align: Clutter.ActorAlign.CENTER});
        pill.add_child(this.badge);
        this.badge.connect('clicked', () => this.review());
        this.card = new MessageCard(settings, {
            hover: hover => this._hover(hover),
            move: step => this.move(step),
            open: () => this._activate(),
            action: (n, action) => {
                if (this.current === n && n.actions.includes(action))
                    this._activate(action);
            },
            dismiss: () => this.current?.destroy(),
            seen: () => this.seen(),
        });
        Main.messageTray.connectObject('queue-changed', () => {
            if (this.current && Main.messageTray._notificationQueue?.some(n => n.urgency === Urgency.CRITICAL))
                this._owner.expire(true);
            else
                this.refresh();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => this.card.layout(), this);
        pill.connectObject('notify::mapped', () => {
            if (!pill.mapped && !this._owner.keepInFullscreen())
                this.close(true);
            this.refresh();
        }, this);
    }

    _allowed(n) {
        return n && this._owner._eligible(n.source) && n.urgency === Urgency.NORMAL &&
            !n.forFeedback && n.source.policy.enable && n.source.policy.showBanners &&
            !n.source.policy.forceExpanded;
    }

    _visible() {
        return this._settings.get_boolean('notifications') &&
            this._desktop.get_boolean('show-banners') && !this._settings.get_boolean('presentation') &&
            !Main.sessionMode.isLocked && Main.sessionMode.hasNotifications && this._pill.mapped;
    }

    remember(n) {
        if (!this._settings.get_boolean('reminders') || n.isTransient || this._pending.has(n))
            return;
        const holder = new TransientSignalHolder(this._pill);
        this._pending.set(n, holder);
        n.connectObject('destroy', () => this._forget(n),
            'activated', () => this._forget(n),
            'notify::urgency', () => this.configure(), holder);
        n.source.policy.connectObject('notify', () => this.configure(), holder);
        if (this._pending.size > 100)
            this._forget(this._pending.keys().next().value);
        this.refresh();
    }

    _forget(n) {
        this._pending.get(n)?.destroy();
        this._pending.delete(n);
        if (this.current === n) {
            // A withdrawn older card must not strand the active, hidden banner.
            if (this._owner._banner && this._owner._banner.notification !== n)
                this._owner.expire(true);
            else
                this.close(true);
        }
        this.refresh();
    }

    _items() {
        const items = new Set(this._pending.keys());
        if (this._owner._banner?.notification)
            items.add(this._owner._banner.notification);
        if (this.current)
            items.add(this.current);
        if (this._settings.get_boolean('card-stack')) {
            for (const n of Main.messageTray._notificationQueue ?? []) {
                if (this._allowed(n))
                    items.add(n);
            }
        }
        return [...items];
    }

    refresh() {
        if (this.current) {
            const list = this._items();
            this.card.stack(list.indexOf(this.current), list.length, this.reviewing);
        }
        const s = this._settings;
        const count = this._pending.size;
        const visible = !!count && this._visible() && s.get_boolean('reminders') &&
            !Main.layoutManager.primaryMonitor?.inFullscreen &&
            !this._owner._banner && !this.current && !Main.overview.visible;
        const pulse = visible && s.get_boolean('reminder-pulse') && s.get_uint('animation-ms') &&
            St.Settings.get().enable_animations;
        this.badge.visible = visible;
        if (visible) {
            const last = [...this._pending.keys()].at(-1);
            const app = s.get_uint('preview-style') === 2 ? '' : last.source.title ?? '';
            this.badge.style = 'color: ' + notificationColor(s, app) + ';';
            this.badge.label = s.get_boolean('reminder-count') ? '● ' + count : '●';
            this.badge.accessible_name = 'Review ' + count + ' pending notifications';
        }
        if (this._pulse !== pulse) {
            this._pulse = pulse;
            this.badge.remove_transition('opacity');
            this.badge.opacity = 255;
            if (pulse)
                this.badge.ease({opacity: 130, duration: 1600, autoReverse: true, repeatCount: -1,
                    mode: Clutter.AnimationMode.EASE_IN_OUT_SINE});
        }
    }

    configure() {
        const s = this._settings;
        for (const n of [...this._pending.keys()]) {
            if (!s.get_boolean('reminders') || !s.get_boolean('notifications') ||
                !this._allowed(n))
                this._forget(n);
        }
        if (this.current) {
            if (!this._visible() || !this._allowed(this.current))
                this.close(true);
            else
                this._draw(false);
        }
        this.refresh();
    }

    show(n, reviewing = false) {
        if (!this._visible() || !this._allowed(n))
            return;
        this._stop();
        this.current = n;
        this.reviewing = reviewing;
        this._watch = new TransientSignalHolder(this._pill);
        const update = () => this._draw(false);
        n.connectObject('notify::title', update, 'notify::body', update,
            'action-added', update, 'action-removed', () => {
                if (!this._redraw)
                    this._redraw = GLib.idle_add_once(GLib.PRIORITY_DEFAULT_IDLE, () => {
                        this._redraw = 0;
                        update();
                    });
            }, 'destroy', () => {
                if (this._owner._banner?.notification && this._owner._banner.notification !== n)
                    this._owner.expire(true);
                else
                    this.close(true);
            }, this._watch);
        global.stage.connectObject('captured-event', (_stage, event) => {
            if (this.reviewing && [Clutter.EventType.BUTTON_PRESS, Clutter.EventType.TOUCH_BEGIN].includes(event.type())) {
                const target = global.stage.get_event_actor(event);
                if (target && !this.card.actor.contains(target) && !this._pill.contains(target))
                    this._owner.expire(true);
                return Clutter.EVENT_PROPAGATE;
            }
            if (event.type() !== Clutter.EventType.KEY_PRESS)
                return Clutter.EVENT_PROPAGATE;
            const key = event.get_key_symbol();
            if (key === Clutter.KEY_Escape) {
                this._owner.expire();
                return Clutter.EVENT_STOP;
            }
            const focus = global.stage.get_key_focus();
            if (focus && this.card.actor.contains(focus) &&
                [Clutter.KEY_Left, Clutter.KEY_Right].includes(key)) {
                this.move(key === Clutter.KEY_Left ? -1 : 1);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }, this._watch);
        this._draw(true);
    }

    _draw(animate) {
        if (!this.current)
            return;
        this.card.show(this.current, animate);
        this.refresh();
        const s = this._settings;
        const extra = s.get_boolean('extra-reading') ?
            Math.min(15, Math.max(0, Math.ceil((this.card.body.text.length - 100) / 35))) : 0;
        this._remaining = (s.get_uint('expanded-seconds') + extra) * 1000;
        this._arm();
    }

    _arm() {
        if (this._timeout)
            GLib.Source.remove(this._timeout);
        this._timeout = 0;
        if (!this.current || !this._owner._banner ||
            (this.card.actor.hover && this._settings.get_boolean('card-hover')))
            return;
        this._started = GLib.get_monotonic_time() / 1000;
        this._timeout = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, Math.ceil(this._remaining), () => {
            this._timeout = 0;
            this._owner.expire();
        });
    }

    _hover(hover) {
        if (!this.current || !this._owner._banner || !this._settings.get_boolean('card-hover'))
            return;
        if (hover && this._timeout)
            this._remaining = Math.max(500, this._remaining - (GLib.get_monotonic_time() / 1000 - this._started));
        this._arm();
    }

    review() {
        if (!this._visible() || !this._pending.size || this._owner._banner)
            return;
        this.show([...this._pending.keys()].at(-1), true);
        this._owner._changed();
        if (this.current)
            this.card.open.grab_key_focus();
    }

    move(step) {
        const items = this._items();
        if (!this.current || items.length < 2)
            return;
        const n = items[(items.indexOf(this.current) + step + items.length) % items.length];
        this.show(n, true);
        this.card.open.grab_key_focus();
    }

    seen() {
        const n = this.current;
        if (!n)
            return;
        n.acknowledged = true;
        this._forget(n);
        this._owner.expire();
    }

    _activate(action = null) {
        const n = this.current;
        if (!n)
            return;
        this._forget(n);
        this._owner.expire();
        if (action)
            action.activate();
        else
            n.activate();
    }

    _stop() {
        this._watch?.destroy();
        this._watch = null;
        for (const id of [this._timeout, this._redraw])
            if (id)
                GLib.Source.remove(id);
        this._timeout = this._redraw = 0;
    }

    close(immediate = false) {
        const manual = this.current && !this._owner._banner;
        this._stop();
        this.current = null;
        this.reviewing = false;
        this.card.hide(immediate);
        this.refresh();
        if (manual)
            this._owner._changed();
    }

    destroy() {
        this._stop();
        this.current = null;
        for (const holder of this._pending.values())
            holder.destroy();
        this._pending.clear();
        this._desktop.disconnectObject(this);
        Main.messageTray.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        this._pill.disconnectObject(this);
        this.card.destroy();
        this.badge.destroy();
    }
}
