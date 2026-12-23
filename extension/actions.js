import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {startShelf, transformText} from './config.js';

export class QuickActions {
    constructor(ext) {
        this._ext = ext;
        this._settings = ext._settings;
        this.menu = new PopupMenu.PopupMenu(ext._pill, 0.5, St.Side.TOP);
        this.menu.box.add_style_class_name('panelark-actions');
        Main.uiGroup.add_child(this.menu.actor);
        this.menu.actor.hide();
        Main.panel.menuManager.addMenu(this.menu);
        const date = ext._date;
        ext._listen(date, 'captured-event', (_actor, event) => {
            if (ext._blocked())
                return Clutter.EVENT_PROPAGATE;
            if (event.type() === Clutter.EventType.BUTTON_PRESS && [2, 3].includes(event.get_button())) {
                this.run(event.get_button() === 3 ? 1 : this._settings.get_uint('middle-action'));
                return Clutter.EVENT_STOP;
            }
            if (event.type() === Clutter.EventType.KEY_PRESS &&
                (event.get_key_symbol() === Clutter.KEY_Menu ||
                (event.get_key_symbol() === Clutter.KEY_Return &&
                 (event.get_state() & Clutter.ModifierType.SHIFT_MASK)))) {
                this.run(1, true);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    run(index, keyboard = false) {
        switch (index) {
        case 0:
            Main.panel.toggleCalendar();
            break;
        case 1:
            if (this.menu.isOpen) {
                this.menu.close();
                return;
            }
            this._populate();
            this.menu.open();
            if (keyboard)
                this.menu.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
            break;
        case 2:
            if (this._settings.get_boolean('file-shelf'))
                startShelf(this._ext.path);
            else
                this.run(1, keyboard);
            break;
        case 3:
            this._ext.openPreferences();
            break;
        }
    }

    _populate() {
        const menu = this.menu;
        menu.removeAll();
        const enabled = key => this._settings.get_boolean(key);
        const power = this._ext._power.status;
        if (enabled('power-action') && power) {
            const text = power.text + (enabled('power-estimate') && power.estimate ? ' · ' + power.estimate : '');
            menu.addMenuItem(new PopupMenu.PopupMenuItem(text, {reactive: false, can_focus: false}));
        }
        if (enabled('file-shelf'))
            menu.addAction('File shelf', () => this.run(2), 'folder-open-symbolic');
        if (enabled('folder-actions')) {
            const folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD);
            if (folder)
                menu.addAction('Downloads', () => this._open(folder), 'folder-download-symbolic');
            menu.addAction('Home folder', () => this._open(GLib.get_home_dir()), 'user-home-symbolic');
        }
        if (enabled('calendar-action'))
            menu.addAction('Calendar', () => this.run(0), 'x-office-calendar-symbolic');
        if (enabled('time-action'))
            menu.addAction('Copy date and time', () => this._copy(GLib.DateTime.new_now_local().format('%F %R')),
                'preferences-system-time-symbolic');
        if (enabled('clipboard-tools')) {
            const tools = new PopupMenu.PopupSubMenuMenuItem('Clipboard tools', true);
            tools.icon.icon_name = 'edit-paste-symbolic';
            for (const [name, action] of [['Keep plain text', 'plain'], ['Trim whitespace', 'trim'],
                ['Join as one line', 'line'], ['UPPERCASE', 'upper'], ['lowercase', 'lower'], ['Clear clipboard', 'clear']])
                tools.menu.addAction(name, () => this.transform(action));
            menu.addMenuItem(tools);
        }
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const privacy = new PopupMenu.PopupSwitchMenuItem('Presentation mode', enabled('presentation'));
        privacy.connect('toggled', (_row, active) => this._settings.set_boolean('presentation', active));
        menu.addMenuItem(privacy);
        menu.addAction('Panelark preferences', () => this.run(3), 'preferences-system-symbolic');
    }

    _open(folder) {
        const uri = Gio.File.new_for_path(folder).get_uri();
        Gio.AppInfo.launch_default_for_uri_async(uri, global.create_app_launch_context(0, -1), null,
            (_source, result) => {
                try {
                    Gio.AppInfo.launch_default_for_uri_finish(result);
                } catch {
                    Main.notifyError('Panelark', 'Could not open the folder.');
                }
            });
    }

    _copy(text) {
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, text);
    }

    transform(action) {
        if (!this._settings.get_boolean('clipboard-tools'))
            return;
        if (action === 'clear') {
            this._copy('');
            return;
        }
        St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_clipboard, value) => {
            if (!this._ext || !this._settings.get_boolean('clipboard-tools'))
                return;
            if (!value || value.length > 1000000) {
                Main.notify('Panelark', 'Copy a smaller piece of text first.');
                return;
            }
            this._copy(transformText(action, value));
        });
    }

    destroy() {
        this.menu.destroy();
        this._ext = null;
    }
}
