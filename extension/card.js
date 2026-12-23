import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {color} from './config.js';

const CENTER = Clutter.ActorAlign.CENTER;
const accents = {whatsapp: '#54da95', telegram: '#58bdff', gmail: '#ff8279', discord: '#a69aff'};

export function notificationColor(settings, app) {
    const base = color(settings.get_string('accent'), '#ff9971');
    if (!settings.get_boolean('app-colors'))
        return base;
    const name = app.trim().toLowerCase();
    for (const entry of settings.get_string('card-accents').split(',')) {
        const [key, value] = entry.split('=');
        if (key.trim().toLowerCase() === name && value)
            return color(value.trim(), base);
    }
    return Object.entries(accents).find(([key]) => name.includes(key))?.[1] ?? base;
}

function plain(n) {
    const body = n.body ?? '';
    if (n.useBodyMarkup) {
        try {
            return Pango.parse_markup(body, -1, '')[2];
        } catch {
            // Invalid markup is safe to display as plain text.
        }
    }
    return body;
}

function label(style, text = '') {
    const widget = new St.Label({text, style_class: style, y_align: CENTER, x_expand: true});
    widget.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return widget;
}

function button(icon, description, click) {
    const actor = new St.Button({
        style_class: 'pa-icon-button', accessible_name: description, can_focus: true,
        y_align: CENTER, child: new St.Icon({icon_name: icon, icon_size: 15}),
    });
    actor.connect('clicked', click);
    return actor;
}

function box(style, vertical = false) {
    return new St.BoxLayout({style_class: style,
        orientation: vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL});
}

// A non-modal overlay. No focus grab when a notification arrives.
export class MessageCard {
    constructor(settings, callbacks) {
        this._settings = settings;
        this._callbacks = callbacks;
        this.actor = box('pa-notice-stack', true);
        this.actor.hide();
        this.actor.reactive = this.actor.track_hover = true;
        this.actor.set_pivot_point(0.5, 0);
        this.actor.connect('notify::hover', () => callbacks.hover(this.actor.hover));
        this._frame = new St.Widget({layout_manager: new Clutter.BinLayout()});
        this.actor.add_child(this._frame);
        this.face = box('pa-notice', true);
        this.face.x_expand = true;
        this.face.y_expand = true;
        this._frame.add_child(this.face);
        this._glow = new St.Widget({reactive: false, x_expand: true, y_expand: true});
        this._frame.add_child(this._glow);
        this.layers = [1, 2].map(i => {
            const layer = new St.Widget({style_class: 'pa-layer-' + i});
            this.actor.add_child(layer);
            return layer;
        });
        const head = box('pa-head');
        this.icon = new St.Icon({icon_size: 20, y_align: CENTER});
        this.app = label('pa-app');
        this.age = label('pa-age');
        this.age.x_expand = false;
        this.dismiss = button('window-close-symbolic', 'Dismiss notification', callbacks.dismiss);
        for (const child of [this.icon, this.app, this.age, this.dismiss])
            head.add_child(child);
        this.face.add_child(head);
        const content = box('pa-content', true);
        content.x_expand = true;
        this.title = label('pa-title');
        this.body = label('pa-body');
        this.body.clutter_text.set_line_wrap(true);
        this.body.clutter_text.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR);
        content.add_child(this.title);
        content.add_child(this.body);
        this.open = new St.Button({child: content, x_expand: true, x_align: Clutter.ActorAlign.FILL,
            style_class: 'pa-open', can_focus: true});
        this.open.connect('clicked', callbacks.open);
        this.face.add_child(this.open);
        this.actions = box('pa-actions');
        this.face.add_child(this.actions);
        this.footer = box('pa-footer');
        this.prev = button('go-previous-symbolic', 'Previous notification', () => callbacks.move(-1));
        this.index = label('pa-index');
        this.index.x_expand = false;
        this.next = button('go-next-symbolic', 'Next notification', () => callbacks.move(1));
        this.seen = new St.Button({label: 'Mark reviewed', can_focus: true, style_class: 'pa-seen'});
        this.seen.connect('clicked', callbacks.seen);
        const space = new St.Widget({x_expand: true});
        for (const child of [this.prev, this.index, this.next, space, this.seen])
            this.footer.add_child(child);
        this.face.add_child(this.footer);
        Main.layoutManager.addChrome(this.actor, {affectsStruts: false, trackFullscreen: false});
    }

    layout() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const width = Math.min(this._settings.get_uint('card-width') * scale, monitor.width - 24 * scale);
        this.actor.set_width(width);
        this.actor.set_position(Math.floor(monitor.x + (monitor.width - width) / 2),
            monitor.y + (monitor.inFullscreen ? 0 : Main.layoutManager.panelBox.height) + 5 * scale);
    }

    show(n, animate) {
        const s = this._settings;
        const style = s.get_uint('preview-style');
        const app = n.source.title || 'Notification';
        const accent = notificationColor(s, style === 2 ? '' : app);
        this.app.text = style === 2 ? 'Notification' : app;
        this.app.style = 'color: ' + accent + ';';
        this.icon.visible = s.get_boolean('card-icon') && style !== 2;
        this.icon.gicon = n.source.icon ?? n.gicon ?? new Gio.ThemedIcon({name: 'preferences-system-notifications-symbolic'});
        const age = n.datetime ? Math.floor(GLib.DateTime.new_now_local().difference(n.datetime) / 60000000) : 0;
        this.age.text = age < 1 ? 'Just now' : age < 60 ? age + ' min ago' : n.datetime.format('%a %R');
        this.title.text = style === 0 && n.title ? n.title : 'New notification';
        this.body.text = !style && s.get_boolean('card-body') ? plain(n).trim() : '';
        this.body.visible = !!this.body.text;
        this.open.accessible_name = this.title.text;
        this.actions.destroy_all_children();
        if (!style && s.get_boolean('card-actions')) {
            for (const action of n.actions.slice(0, 3)) {
                const item = new St.Button({child: label('pa-action-label', action.label),
                    accessible_name: action.label, x_expand: true, can_focus: true, style_class: 'pa-action'});
                item.connect('clicked', () => this._callbacks.action(n, action));
                this.actions.add_child(item);
            }
        }
        this.actions.visible = this.actions.get_n_children() > 0;
        this.layout();
        this.actor.show();
        // Limit actual line height so scaling and large fonts work as expected.
        const text = this.body.clutter_text;
        if (this.body.visible) {
            const measure = text.get_layout().copy();
            measure.set_width(-1);
            measure.set_text('Ag', -1);
            const line = measure.get_pixel_size()[1];
            const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            this.body.style = 'max-height: ' + Math.ceil(line * s.get_uint('card-lines') / scale) + 'px;';
        }
        this._glow.remove_all_transitions();
        this._glow.style = 'border-radius: 22px; border: 2px solid ' + accent + ';';
        this._glow.opacity = 0;
        this.actor.remove_all_transitions();
        this.actor.set_scale(1, 1);
        this.actor.opacity = 255;
        this.actor.translation_y = 0;
        const effect = s.get_uint('card-animation');
        const duration = effect === 3 ? 0 : s.get_uint('animation-ms');
        if (animate && duration) {
            this.actor.opacity = 0;
            this.actor.translation_y = effect === 2 ? 0 : -10;
            if (effect === 0)
                this.actor.set_scale(0.83, 0.68);
            this.actor.ease({translation_y: 0, scale_x: 1, scale_y: 1, opacity: 255,
                duration: effect === 0 ? duration * 1.5 : duration,
                mode: effect === 0 ? Clutter.AnimationMode.EASE_OUT_BACK : Clutter.AnimationMode.EASE_OUT_CUBIC});
            if (s.get_boolean('card-glow')) {
                this._glow.opacity = 210;
                this._glow.ease({opacity: 0, duration: 1450, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            }
        }
    }

    stack(index, count, reviewing) {
        const stacked = count > 1 && (reviewing || this._settings.get_boolean('card-stack'));
        this.footer.visible = stacked || this._settings.get_boolean('reminders');
        this.seen.visible = this._settings.get_boolean('reminders');
        this.prev.visible = this.next.visible = stacked;
        this.index.text = stacked ? (index + 1) + ' of ' + count : '';
        this.layers.forEach((layer, i) => {
            layer.visible = stacked && count > i + 1 && this._settings.get_boolean('card-stack');
        });
        this.layout();
    }

    hide(immediate = false) {
        this.actor.remove_all_transitions();
        this._glow.remove_all_transitions();
        const duration = immediate || this._settings.get_uint('card-animation') === 3
            ? 0 : Math.min(160, this._settings.get_uint('animation-ms'));
        const finish = () => {
            this.actor.hide();
            this.actions.destroy_all_children();
            this.icon.gicon = null;
            this.app.text = this.title.text = this.body.text = this.open.accessible_name = '';
        };
        if (duration && this.actor.visible) {
            this.actor.ease({opacity: 0, translation_y: -7, duration, onComplete: finish});
        } else {
            finish();
        }
    }

    destroy() {
        this.actor.remove_all_transitions();
        Main.layoutManager.removeChrome(this.actor);
        this.actor.destroy();
    }
}
