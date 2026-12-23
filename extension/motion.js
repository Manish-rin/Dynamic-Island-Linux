import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {effects, paintEffect, palette} from './effects.js';

export class PillMotion {
    constructor(pill) {
        this._pill = pill;
        this.leading = this._area(() => this.kind);
        this.trailing = this._area(() => 'charging');
        this._mapped = pill.connect('notify::mapped', () => this._sync());
    }

    _area(getKind) {
        const area = new St.DrawingArea({
            style_class: 'panelark-motion', y_align: Clutter.ActorAlign.CENTER, visible: false,
        });
        area.connect('repaint', () => {
            const paint = this._effects?.[getKind()];
            if (!paint)
                return;
            const cr = area.get_context();
            try {
                const [width, height] = area.get_surface_size();
                paintEffect(cr, width, height, paint, this._time(), this._palette);
            } finally {
                cr.$dispose();
            }
        });
        return area;
    }

    configure(settings, theme) {
        this._speed = settings.get_uint('motion-speed') / 100;
        this._idleCycle = 2.6 + settings.get_uint('idle-rest');
        this._palette = palette(theme);
        this._enabled = settings.get_boolean('show-icons') && settings.get_uint('animation-ms') > 0 &&
            St.Settings.get().enable_animations;
        this._effects = {};
        for (const [kind, group] of Object.entries(effects))
            this._effects[kind] = group.styles[settings.get_uint('animate-' + kind)]?.paint;
        this._state = null;
    }

    update(mode, playing, progressKind, charging, blocked) {
        const enabled = this._enabled && !blocked;
        const bolt = enabled && charging && !!this._effects.charging;
        let kind = null;
        if (enabled) {
            if (bolt && (mode === 'time' || mode === 'power'))
                kind = 'charging';
            else if (mode === 'time' && !bolt)
                kind = 'idle';
            else if (mode === 'media' && playing)
                kind = 'music';
            else if (mode === 'progress' || mode === 'printing')
                kind = progressKind;
        }
        this.kind = this._effects[kind] ? kind : null;
        this.leading.visible = !!this.kind;
        this.trailing.visible = bolt && this.kind !== 'charging';
        this._sync();
    }

    _time() {
        const seconds = (GLib.get_monotonic_time() - this._start) / 1e6;
        return this.kind === 'idle' ? (seconds * this._speed) % this._idleCycle : seconds * this._speed;
    }

    _sync() {
        if (!this._pill.mapped || (!this.kind && !this.trailing.visible)) {
            this._stop();
            return;
        }
        const state = [this.kind, this.trailing.visible, this._speed].join('/');
        if (state === this._state)
            return;
        this._stop();
        this._state = state;
        this._start = GLib.get_monotonic_time();
        this._run();
    }

    _run() {
        const frame = () => {
            if (this.kind)
                this.leading.queue_repaint();
            if (this.trailing.visible)
                this.trailing.queue_repaint();
            // Park the frame clock between passes of the idle orbit.
            const t = this._time();
            if (this.kind === 'idle' && t >= 2.6) {
                const delay = Math.ceil((this._idleCycle - t) * 1000 / this._speed);
                this._timer = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, delay, () => this._run());
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        };
        if (frame())
            this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this.kind === 'music' ? 33 : 45, frame);
    }

    _stop() {
        if (this._timer)
            GLib.Source.remove(this._timer);
        this._timer = 0;
        this._state = null;
    }

    destroy() {
        this._stop();
        this._pill.disconnect(this._mapped);
    }
}
