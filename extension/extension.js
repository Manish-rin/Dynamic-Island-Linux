import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GnomeDesktop from 'gi://GnomeDesktop';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {Extension, InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as LoginManager from 'resource:///org/gnome/shell/misc/loginManager.js';
import {BarLevel} from 'resource:///org/gnome/shell/ui/barLevel.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {BluetoothConnections, Players, Power, levelStatus} from './sources.js';
import {NotificationPreview} from './notifications.js';
import {appearance, clockText} from './config.js';
import {Activities} from './activities.js';
import {QuickActions} from './actions.js';
import {PillMotion} from './motion.js';
import {PrintJobs} from './printing.js';

const CENTER = Clutter.ActorAlign.CENTER;
const VERTICAL = Clutter.Orientation.VERTICAL;

function label(style) {
    const actor = new St.Label({style_class: style, y_align: CENTER});
    actor.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return actor;
}

function button(icon, name, click) {
    const actor = new St.Button({
        style_class: 'di-control', accessible_name: name,
        can_focus: true, y_align: CENTER,
        child: new St.Icon({icon_name: icon, icon_size: 18}),
    });
    actor.connect('clicked', click);
    return actor;
}

class MediaCard {
    constructor(source, control, calendar) {
        this.menu = new PopupMenu.PopupMenu(source, 0.5, St.Side.TOP);
        this.menu.box.add_style_class_name('di-card');
        Main.uiGroup.add_child(this.menu.actor);
        this.menu.actor.hide();
        Main.panel.menuManager.addMenu(this.menu);

        const header = new St.BoxLayout({style_class: 'di-header'});
        this.art = new St.Icon({
            icon_size: 46, style_class: 'di-art', y_align: CENTER,
            fallback_icon_name: 'audio-x-generic-symbolic',
        });
        header.add_child(this.art);
        const info = new St.BoxLayout({orientation: VERTICAL, x_expand: true, y_align: CENTER});
        this.title = label('di-title');
        this.artist = label('di-artist');
        info.add_child(this.title);
        info.add_child(this.artist);
        header.add_child(info);
        header.add_child(button('x-office-calendar-symbolic', 'Calendar and notifications', () => {
            this.menu.close(false);
            calendar();
        }));
        this.menu.box.add_child(header);

        const row = new St.BoxLayout({style_class: 'di-transport', x_align: CENTER});
        this.controls = {};
        for (const [method, icon] of [
            ['Previous', 'skip-backward'], ['PlayPause', 'playback-start'], ['Next', 'skip-forward'],
        ]) {
            const action = button(`media-${icon}-symbolic`, method, () => control(method));
            this.controls[method] = action;
            row.add_child(action);
        }
        this.controls.PlayPause.add_style_class_name('di-primary');
        this.menu.box.add_child(row);
    }

    update(player, artwork) {
        const {track, playing, actions} = player;
        this.title.text = track.title;
        this.artist.text = track.artist || (playing ? 'Playing' : 'Paused');
        this.art.visible = artwork;
        if (artwork && this._art !== track.art) {
            this._art = track.art;
            this.art.gicon = track.art
                ? new Gio.FileIcon({file: Gio.File.new_for_uri(track.art)})
                : new Gio.ThemedIcon({name: 'audio-x-generic-symbolic'});
        }
        this.controls.PlayPause.child.icon_name = playing
            ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
        this.controls.PlayPause.accessible_name = playing ? 'Pause' : 'Play';
        for (const [name, actor] of Object.entries(this.controls)) {
            actor.reactive = actor.can_focus = actions[name];
            actor.opacity = actions[name] ? 255 : 85;
        }
    }
}

export default class Panelark extends Extension {
    enable() {
        const date = Main.panel.statusArea.dateMenu;
        const clock = date?._clockDisplay;
        if (!clock?.get_parent() || !date._clickGesture)
            throw new Error('Unsupported GNOME clock layout');

        this._date = date;
        this._quietUntil = 0;
        this._signals = [];
        this._original = {
            visible: clock.visible, label: date.label_actor,
            gesture: date._clickGesture.get_enabled(),
        };
        try {
            this._settings = this.getSettings();
            this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
            this._build(clock);
            this._players = new Players(() => this._render());
            this._power = new Power(() => this._powerChange(), Gio.DBus.system, () => this._render());
            this._watchLevels();
            this._preview = new NotificationPreview(this._pill,
                () => !this._blocked() && !this._card.menu.isOpen && !this._date.menu.isOpen &&
                    !this._actions.menu.isOpen,
                () => this._render(), this._settings, this._motion);
            this._activities = new Activities(this._settings, () => this._render());
            this._printer = new PrintJobs(this.path, this._settings, () => this._render());
            this._listen(this._settings, 'changed', (_settings, key) => this._configure(key));
            this._listen(this._interface, 'changed::clock-format', () => this._render());
            this._listen(this._interface, 'changed::clock-show-seconds', () => this._syncSeconds());
            this._listen(St.Settings.get(), 'notify::enable-animations', () => this._configure());
            this._configure();
            // The Quick Settings indicators load asynchronously during login.
            if (Main.layoutManager._startingUp)
                this._listen(Main.layoutManager, 'startup-complete', () => this._watchBluetooth());
            else
                this._watchBluetooth();
            this._login = LoginManager.getLoginManager();
            this._listen(this._login, 'prepare-for-sleep', (_manager, asleep) => {
                this._quietUntil = asleep ? Infinity : GLib.get_monotonic_time() + 2000000;
                this._reset();
            });
            this._listen(Main.overview, 'showing', () => this._reset());
            this._listen(Main.overview, 'hidden', () => this._visibility());
            this._listen(global.display, 'in-fullscreen-changed', () => this._visibility());
            this._listen(Main.layoutManager, 'monitors-changed', () => this._visibility());
            this._render();
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    _listen(object, signal, callback) {
        this._signals.push([object, object.connect(signal, callback)]);
    }

    _configure(key) {
        const s = this._settings;
        if (['downloads', 'watch-downloads', 'presentation'].includes(key))
            this._activities.configure();
        if (key === 'printing')
            this._printer.configure();
        if (!key || key.startsWith('card-') || key.startsWith('reminder') ||
            ['presentation', 'notifications', 'excluded-apps', 'preview-seconds', 'expanded-seconds',
                'hide-fullscreen',
                'auto-expand', 'app-colors', 'preview-style', 'accent', 'extra-reading', 'animation-ms'].includes(key))
            this._preview.configure(key);
        if (key === 'presentation' || (key === 'media' && !s.get_boolean('media')))
            this._card.menu.close(false);
        if (key === 'presentation' || key === 'bluetooth')
            this._clearBluetooth();
        if (key === 'presentation' || key === 'power')
            this._clearPower();
        if (key === 'presentation' || key === this._level?.mode)
            this._clearLevel();
        this._duration = s.get_uint('animation-ms');
        this._theme = appearance(s);
        if (!key || key.startsWith('animate-') ||
            ['animation-ms', 'motion-speed', 'idle-rest', 'show-icons', 'accent', 'theme'].includes(key))
            this._motion.configure(s, this._theme);
        this._pill.style = this._theme.css;
        this._key = null;
        this._render();
    }

    _syncSeconds() {
        // WallClock already ticks once per second when GNOME shows seconds.
        const needed = this._mode === 'time' && this._pill.mapped && this._quietUntil !== Infinity &&
            this._settings.get_boolean('clock-seconds') && !this._interface.get_boolean('clock-show-seconds');
        if (needed && !this._seconds) {
            this._seconds = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                this._render();
                return GLib.SOURCE_CONTINUE;
            });
        } else if (!needed && this._seconds) {
            GLib.Source.remove(this._seconds);
            this._seconds = 0;
        }
    }

    _build(clock) {
        this._clock = new GnomeDesktop.WallClock({time_only: true});
        this._listen(this._clock, 'notify::clock', () => {
            if (this._mode === 'time' && this._pill.mapped)
                this._render();
        });
        this._pill = new St.BoxLayout({
            style_class: 'di-pill', y_align: CENTER, clip_to_allocation: true,
        });
        this._icon = new St.Icon({style_class: 'di-symbol', y_align: CENTER});
        this._motion = new PillMotion(this._pill);
        this._listen(this._pill, 'notify::mapped', () => {
            if (this._mode === 'time' && this._pill.mapped)
                this._render();
            else
                this._syncSeconds();
        });
        this._text = label('di-text');
        this._text.x_expand = true;
        this._text.x_align = CENTER;
        this._pill.add_child(this._icon);
        this._pill.add_child(this._motion.leading);
        this._meter = new BarLevel({style_class: 'di-meter', y_align: CENTER, visible: false});
        this._pill.add_child(this._meter);
        this._pill.add_child(this._text);
        this._chevron = new St.Icon({
            style_class: 'di-chevron', y_align: CENTER, visible: false,
        });
        this._pill.add_child(this._chevron);
        this._pill.add_child(this._motion.trailing);
        // Keep the date menu, its shortcut, and the symmetric notification indicators.
        clock.get_parent().insert_child_below(this._pill, clock);
        clock.hide();
        this._date.label_actor = this._text;
        this._card = new MediaCard(this._pill,
            method => this._players.control(this._pinned, method),
            () => Main.panel.toggleCalendar());
        this._listen(this._card.menu, 'open-state-changed', (_menu, open) => {
            this._pinned = open ? this._players.current : null;
            this._render();
        });

        this._actions = new QuickActions(this);
        this._listen(this._actions.menu, 'open-state-changed', (_menu, open) => {
            if (open)
                this._preview.expire(true);
        });
        this._listen(this._date.menu, 'open-state-changed', (_menu, open) => {
            if (open)
                this._preview.expire(true);
        });
        this._listen(this._date, 'captured-event', (_actor, event) => {
            const inbox = this._preview.inbox;
            if (!inbox.badge.visible)
                return Clutter.EVENT_PROPAGATE;
            if (event.type() === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1) {
                const [ok, x, y] = inbox.badge.transform_stage_point(...event.get_coords());
                if (ok && x >= 0 && x < inbox.badge.width && y >= 0 && y < inbox.badge.height) {
                    inbox.review();
                    return Clutter.EVENT_STOP;
                }
            }
            if (event.type() === Clutter.EventType.KEY_PRESS && inbox.badge.has_key_focus() &&
                [Clutter.KEY_Return, Clutter.KEY_space].includes(event.get_key_symbol())) {
                inbox.review();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this._click = new Clutter.ClickGesture({enabled: false});
        this._click.set_recognize_on_press(true);
        this._listen(this._click, 'recognize', () => this._activatePill());
        this._date.add_action(this._click);
        this._listen(this._date, 'captured-event', (_actor, event) => {
            if (!this._click.get_enabled() || event.type() !== Clutter.EventType.KEY_PRESS)
                return Clutter.EVENT_PROPAGATE;
            const key = event.get_key_symbol();
            if (![Clutter.KEY_Return, Clutter.KEY_space, Clutter.KEY_Down].includes(key))
                return Clutter.EVENT_PROPAGATE;
            this._activatePill(true);
            return Clutter.EVENT_STOP;
        });
    }

    _activatePill(keyboard = false) {
        if (this._preview.inbox.current && !this._preview.status) {
            this._preview.expire();
            return;
        }
        if (this._preview.status) {
            if (this._level)
                this._clearLevel(true);
            else
                this._preview.toggle();
            return;
        }
        if (this._progressVisible) {
            this._actions.run(1, keyboard);
            return;
        }
        if (!this._activePlayer()) {
            this._actions.run(this._settings.get_uint('idle-action'), keyboard);
            return;
        }
        this._card.menu.toggle();
        if (keyboard && this._card.menu.isOpen)
            this._card.menu.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    _watchBluetooth() {
        const client = Main.panel.statusArea.quickSettings?._bluetooth?._client;
        if (!client?.getDevices)
            return;

        this._bluetooth = new BluetoothConnections(client);
        this._listen(client, 'devices-changed', () => this._bluetoothChanged());
        this._listen(client, 'notify::active', () => this._bluetoothChanged());
    }

    _bluetoothChanged() {
        if (!this._settings.get_boolean('bluetooth') || this._blocked() ||
            GLib.get_monotonic_time() < this._quietUntil) {
            this._bluetooth.update();
            return;
        }

        // Device removal and adapter power changes can arrive in the same burst.
        if (this._btPending)
            return;
        this._btPending = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, 300, () => {
            this._btPending = 0;
            const notice = this._bluetooth.update();
            if (!notice || this._blocked() || !this._pill.mapped)
                return;
            this._clearBluetooth();
            this._btNotice = notice;
            this._btExpiry = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, this._settings.get_uint('notice-seconds') * 1000, () => {
                this._btExpiry = 0;
                this._btNotice = null;
                this._render();
            });
            this._render();
        });
    }

    _clearBluetooth() {
        if (this._btPending)
            GLib.Source.remove(this._btPending);
        if (this._btExpiry)
            GLib.Source.remove(this._btExpiry);
        this._btPending = this._btExpiry = 0;
        this._btNotice = null;
    }

    _watchLevels() {
        // GNOME 50 routes show(), showOne() and showAll() through this per-display call.
        // Do not suppress secondary displays, unrelated icons or hidden-panel feedback.
        const manager = Main.osdWindowManager;
        this._injections = new InjectionManager();
        const island = this;
        if (typeof manager._showOsdWindow === 'function') {
            this._injections.overrideMethod(manager, '_showOsdWindow', original =>
                function (monitor, icon, label, value, maximum) {
                    if (monitor === Main.layoutManager.primaryIndex) {
                        try {
                            const name = icon?.get_names?.()[0];
                            if (island._showLevel(name, value, maximum))
                                return;
                        } catch (error) {
                            console.warn(`Panelark: ${error.message}`);
                        }
                        island._clearLevel(true);
                    }
                    return original.call(this, monitor, icon, label, value, maximum);
                });
            this._injections.overrideMethod(manager, 'hideAll', original =>
                function () {
                    island._clearLevel(true);
                    return original.call(this);
                });
        }

        // Dragging the output slider does not request an OSD. Brightness already does.
        const output = Main.panel.statusArea.quickSettings?._volumeOutput?._output;
        if (output) {
            this._listen(output, 'stream-updated', () => {
                if (output.mapped && output.stream)
                    this._showLevel(output.getIcon(), output.getLevel(), output.getMaxLevel());
            });
        }
    }

    _showLevel(name, value, maximum) {
        const status = levelStatus(name, value, maximum);
        if (!status || !this._settings.get_boolean(status.mode) || this._blocked() ||
            !this._pill.mapped || !this._pill.get_paint_opacity())
            return false;

        this._clearLevel();
        this._level = status;
        this._levelTimer = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, this._settings.get_uint('level-ms'), () => {
            this._levelTimer = 0;
            this._level = null;
            this._render();
        });
        this._render();
        return true;
    }

    _clearLevel(refresh = false) {
        if (!this._levelTimer)
            return;
        GLib.Source.remove(this._levelTimer);
        this._levelTimer = 0;
        this._level = null;
        if (refresh)
            this._render();
    }

    _blocked() {
        return Main.overview.visible || Main.layoutManager.primaryMonitor?.inFullscreen ||
            this._quietUntil === Infinity;
    }

    _visibility() {
        this._preview.inbox.refresh();
        this._preview.inbox.card.layout();
        if (this._blocked())
            this._reset(this._preview.keepInFullscreen());
        else
            this._render();
    }

    _reset(keepCard = false) {
        if (!keepCard)
            this._preview.expire(true);
        this._preview.inbox.refresh();
        this._clearBluetooth();
        this._bluetooth?.update();
        this._clearLevel();
        this._clearPower();
        this._card.menu.close(false);
        this._actions.menu.close(false);
        this._render();
    }

    _clearPower() {
        if (this._timer)
            GLib.Source.remove(this._timer);
        this._timer = 0;
        this._showPower = false;
    }

    _powerChange() {
        this._clearPower();
        if (!this._settings.get_boolean('power') || this._blocked() || GLib.get_monotonic_time() < this._quietUntil)
            return;
        // UPower updates AC and battery state in separate signals.
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            this._showPower = true;
            this._render();
            this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this._settings.get_uint('notice-seconds') * 1000, () => {
                this._timer = 0;
                this._showPower = false;
                this._render();
                return GLib.SOURCE_REMOVE;
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    _activePlayer() {
        if (!this._settings.get_boolean('media') || this._settings.get_boolean('presentation'))
            return null;
        const player = this._players.current;
        return this._pinned ?? (player?.playing || this._settings.get_boolean('show-paused') ? player : null);
    }

    _render() {
        if (this._pinned && !this._pinned.active) {
            this._card.menu.close(false);
            return;
        }
        const s = this._settings;
        const blocked = this._blocked() || s.get_boolean('presentation');
        const player = blocked ? null : this._activePlayer();
        if (player && this._card.menu.isOpen)
            this._card.update(player, s.get_boolean('show-artwork'));
        const preview = blocked ? null : this._preview.status;
        const power = this._showPower && !blocked ? this._power.status : null;
        let mode = 'time';
        let title;
        let icon = null;
        let level = blocked ? null : this._level;
        const print = blocked ? null : this._printer.status;
        const notice = blocked ? null : level ?? (preview?.expanded ? print : null) ?? preview ?? print ?? this._btNotice;
        const progress = blocked || notice || power || this._pinned ||
            (player && !s.get_boolean('progress-priority')) ? null : this._activities.status;
        if (notice) {
            mode = notice.mode;
            title = notice.text;
            icon = notice.icon;
            if (notice === this._btNotice && !s.get_boolean('device-names'))
                title = mode === 'connected' ? 'Bluetooth connected' : 'Bluetooth disconnected';
        } else if (power) {
            mode = 'power';
            title = power.text + (s.get_boolean('power-estimate') && power.estimate ? ' · ' + power.estimate : '');
            icon = power.icon;
        } else if (progress) {
            ({mode, text: title, icon} = progress);
            if (Number.isFinite(progress.value))
                level = progress;
        } else if (player) {
            mode = 'media';
            title = player.track.title;
            if (s.get_boolean('show-artist') && player.track.artist)
                title += ' · ' + player.track.artist;
            icon = player.playing ? 'audio-x-generic-symbolic' : 'media-playback-pause-symbolic';
        } else {
            title = clockText(s, this._clock.clock, this._interface.get_string('clock-format') === '24h');
        }
        this._mode = mode;
        this._syncSeconds();
        this._progressVisible = mode === 'progress';
        const interactive = !!(player || preview || this._preview.inbox.current || this._progressVisible ||
            (!this._blocked() && s.get_uint('idle-action')));
        this._click.set_enabled(interactive);
        this._date._clickGesture.set_enabled(!interactive && this._original.gesture);
        this._chevron.visible = mode === 'notification';
        if (this._chevron.visible)
            this._chevron.icon_name = preview.expanded ? 'pan-up-symbolic' : 'pan-down-symbolic';
        const charging = this._power.charging && s.get_boolean('power');
        const saving = !!this._power.onBattery && s.get_boolean('battery-saver');
        const key = JSON.stringify([mode, title, icon, level?.maximum, level?.value, charging, blocked, saving]);
        if (key === this._key)
            return;
        this._key = key;
        const pill = this._pill;
        const updating = level && this._meter.visible && pill.has_style_class_name('di-' + mode);
        this._text.text = title;
        this._motion.update(mode, player?.playing, mode === 'printing' ? print.kind : progress?.kind,
            charging, blocked, saving);
        this._icon.visible = !!icon && !this._motion.kind && s.get_boolean('show-icons');
        const accent = this._theme.accent;
        this._icon.style = ['media', 'progress'].includes(mode) ? 'color: ' + accent + ';'
            : this._theme.light ? 'color: #483978;' : null;
        this._meter.style = mode === 'progress' ? '-barlevel-active-background-color: ' + accent + ';' : null;
        const width = s.get_uint(mode === 'media' ? 'max-width' : 'notice-width');
        this._text.style = 'max-width: ' + width + 'em;';
        if (icon)
            this._icon.icon_name = icon;
        if (level) {
            this._meter.maximum_value = level.maximum;
            this._meter.accessible_name = mode === 'volume' ? 'Volume' : mode === 'progress' ? 'Progress' : 'Display brightness';
            if (updating) {
                this._meter.ease_property('value', level.value, {
                    duration: Math.min(90, this._duration), mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                });
                return;
            }
            this._meter.remove_transition('value');
            this._meter.value = level.value;
        }
        const before = pill.width;
        pill.remove_transition('width');
        pill.set_width(-1);
        pill.style_class = 'di-pill di-' + mode;
        this._meter.visible = !!level;
        if (!pill.mapped || !before || this._blocked())
            return;

        const [, after] = pill.get_preferred_width(-1);
        if (before !== after) {
            pill.width = before;
            pill.ease({
                width: after, duration: this._duration, mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
                onComplete: () => pill.set_width(-1),
            });
        }
        if (mode !== 'time') {
            this._text.opacity = 100;
            this._text.ease({opacity: 255, duration: this._duration});
        }
    }

    disable() {
        this._mode = null;
        this._printer?.destroy();
        this._printer = null;
        if (this._seconds)
            GLib.Source.remove(this._seconds);
        this._seconds = 0;
        this._activities?.destroy();
        this._preview?.destroy();
        this._motion?.destroy();
        this._motion = null;
        this._preview = this._chevron = null;
        this._clearBluetooth();
        this._bluetooth = null;
        this._injections?.clear();
        this._injections = null;
        this._clearLevel();
        this._clearPower();
        for (const [object, id] of this._signals)
            object.disconnect(id);
        this._signals = [];
        this._players?.destroy();
        this._power?.destroy();
        this._actions?.destroy();
        this._card?.menu.destroy();
        if (this._click)
            this._date.remove_action(this._click);
        this._date._clickGesture.set_enabled(this._original.gesture);
        this._date.label_actor = this._original.label;
        this._date._clockDisplay.visible = this._original.visible;
        this._pill?.destroy();
        this._date = this._original = this._clock = this._click = null;
        this._card = this._players = this._power = this._pinned = null;
        this._pill = this._icon = this._meter = this._text = this._login = null;
        this._key = null;
        this._actions = this._activities = this._settings = this._interface = this._theme = null;
        this._quietUntil = 0;
    }
}
