import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {appearance, color, startShelf} from './config.js';

export default class PanelarkPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(790, 720);
        window.search_enabled = true;
        let page, group;
        const subscriptions = [];
        const watch = (signal, fn) => subscriptions.push(settings.connect(signal, fn));
        const section = (title, icon) => {
            page = new Adw.PreferencesPage({title, icon_name: icon});
            window.add(page);
        };
        const heading = (title, description = '') => {
            group = new Adw.PreferencesGroup({title, description});
            page.add(group);
        };
        const toggle = (key, title, subtitle = '') => {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            group.add(row);
            return row;
        };
        const choice = (key, title, labels) => {
            const row = new Adw.ComboRow({title, model: Gtk.StringList.new(labels)});
            settings.bind(key, row, 'selected', Gio.SettingsBindFlags.DEFAULT);
            group.add(row);
            return row;
        };
        const number = (key, title, subtitle = '', step = 1) => {
            const [low, high] = settings.settings_schema.get_key(key).get_range().recursiveUnpack()[1];
            const row = Adw.SpinRow.new_with_range(low, high, step);
            row.title = title;
            row.subtitle = subtitle;
            const sync = () => { row.value = settings.get_uint(key); };
            sync();
            watch('changed::' + key, sync);
            row.connect('notify::value', () => settings.set_uint(key, Math.round(row.value)));
            group.add(row);
            return row;
        };
        const swatch = (key, title) => {
            const row = new Adw.ActionRow({title});
            const button = new Gtk.ColorDialogButton({
                dialog: new Gtk.ColorDialog({with_alpha: false, title}),
                valign: Gtk.Align.CENTER,
            });
            const sync = () => {
                const rgba = new Gdk.RGBA();
                rgba.parse(color(settings.get_string(key), '#0c0c10'));
                button.rgba = rgba;
            };
            sync();
            watch('changed::' + key, sync);
            button.connect('notify::rgba', () => {
                const {red, green, blue} = button.rgba;
                settings.set_string(key, '#' + [red, green, blue].map(v =>
                    Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
            });
            row.add_suffix(button);
            row.activatable_widget = button;
            group.add(row);
            return row;
        };
        const action = (title, subtitle, icon, fn) => {
            const row = new Adw.ActionRow({title, subtitle, activatable: true});
            row.add_prefix(new Gtk.Image({icon_name: icon}));
            row.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'}));
            row.connect('activated', fn);
            group.add(row);
            return row;
        };
        const dependent = (key, ...rows) => {
            for (const row of rows)
                settings.bind(key, row, 'sensitive', Gio.SettingsBindFlags.GET);
        };

        section('General', 'preferences-system-symbolic');
        heading('Panelark  ·  v' + this.metadata.version,
            'Right-click the pill or press Shift + Enter while it has focus for quick actions.');
        const actions = ['Calendar', 'Quick actions', 'File shelf', 'Preferences'];
        choice('idle-action', 'Click the idle clock', actions);
        choice('middle-action', 'Middle-click', [...actions, 'Do nothing']);
        heading('Clock');
        choice('clock-format', 'Time format', ['Follow GNOME', '12-hour', '24-hour']);
        choice('clock-date', 'Date beside the time', ['Off', 'Weekday', 'Month and day', 'Weekday, month and day']);
        toggle('clock-seconds', 'Show seconds', 'GNOME’s own seconds setting still applies in system mode.');
        heading('About');
        action('Panelark on GitHub', 'By Manish Singh  ·  manishincode@gmail.com', 'help-about-symbolic',
            () => new Gtk.UriLauncher({uri: this.metadata.url}).launch(window, null, null));
        action('Restore defaults', 'Reset all Panelark settings on every page.', 'edit-undo-symbolic', () => {
            const dialog = new Adw.AlertDialog({
                heading: 'Restore Panelark defaults?',
                body: 'This resets appearance, activities, privacy and tools. Your files stay where they are.',
            });
            dialog.add_response('cancel', 'Cancel');
            dialog.add_response('reset', 'Restore defaults');
            dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
            dialog.close_response = 'cancel';
            dialog.connect('response', (_dialog, response) => {
                if (response === 'reset') {
                    for (const key of settings.settings_schema.list_keys())
                        settings.reset(key);
                }
            });
            dialog.present(window);
        });

        section('Appearance', 'applications-graphics-symbolic');
        heading('Pill preview');
        const preview = new Gtk.Box({halign: Gtk.Align.CENTER, spacing: 7,
            margin_top: 8, margin_bottom: 12, css_classes: ['panelark-sample']});
        const icon = new Gtk.Image({icon_name: 'audio-x-generic-symbolic'});
        preview.append(icon);
        preview.append(new Gtk.Label({label: 'Afterglow'}));
        group.add(preview);
        const provider = new Gtk.CssProvider();
        const display = window.get_display();
        Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
        heading('Colors');
        choice('theme', 'Pill theme', ['Midnight', 'Daylight', 'Custom']);
        const bg = swatch('background', 'Custom background');
        const fg = swatch('foreground', 'Custom text');
        swatch('accent', 'Media and progress accent');
        number('opacity', 'Background opacity (%)', 'Set to zero for a transparent background.', 5);
        toggle('border', 'Outline');
        const draw = () => {
            const {css, accent} = appearance(settings);
            provider.load_from_string('.panelark-sample {' + css + '} .panelark-sample image {color: ' + accent + ';}');
            icon.visible = settings.get_boolean('show-icons');
            bg.sensitive = fg.sensitive = settings.get_uint('theme') === 2;
        };
        watch('changed', draw);
        draw();
        heading('Shape and typography', 'Values use logical pixels unless indicated. The panel sets the available height.');
        number('radius', 'Corner radius');
        number('min-width', 'Minimum width');
        number('max-width', 'Maximum track width (em)');
        number('notice-width', 'Maximum clock and notice width (em)');
        number('padding', 'Horizontal padding');
        number('height-padding', 'Vertical padding');
        number('font-size', 'Text size', 'Zero follows GNOME. Custom sizes start at 9 px.');
        toggle('bold', 'Bold text');
        toggle('show-icons', 'Show activity icons');
        number('animation-ms', 'Pill transition time (ms)', 'Zero disables transitions. GNOME reduced motion takes precedence.', 10);

        section('Activities', 'media-playback-start-symbolic');
        heading('Media');
        toggle('media', 'Media player');
        dependent('media', toggle('show-paused', 'Keep paused tracks visible'),
            toggle('show-artist', 'Include artist in the pill'), toggle('show-artwork', 'Show local artwork in the player'));
        heading('Device feedback');
        toggle('volume', 'Output volume');
        toggle('brightness', 'Screen brightness');
        number('level-ms', 'Level display time (ms)', '', 100);
        toggle('bluetooth', 'Bluetooth connections');
        dependent('bluetooth', toggle('device-names', 'Include device names'));
        toggle('power', 'Power source changes');
        toggle('power-estimate', 'Battery time estimates', 'Use the system estimate when available.');
        number('notice-seconds', 'Device notice time (seconds)');
        heading('Smart activities', 'Panelark listens for progress from compatible apps and its file shelf.');
        toggle('downloads', 'Download progress');
        toggle('transfers', 'File transfers and other app progress');
        toggle('progress-priority', 'Show progress ahead of media');
        toggle('show-progress-app', 'Show the reporting app');
        dependent('downloads', toggle('watch-downloads', 'Watch local Downloads for partial files',
            'Also show bytes for new .part and .crdownload files when apps supply no percentage.'));

        section('Privacy', 'preferences-system-privacy-symbolic');
        heading('Screen sharing');
        toggle('presentation', 'Presentation mode',
            'Keep the clock visible. Hide activity titles and send ordinary banners to history. Critical alerts still appear.');
        heading('Desktop notifications', 'GNOME controls Do Not Disturb, sounds and per-app permissions.');
        toggle('notifications', 'Expandable previews', 'Turn off to use standard GNOME banners.');
        const exclusion = new Adw.EntryRow({title: 'Excluded app names, separated by commas'});
        settings.bind('excluded-apps', exclusion, 'text', Gio.SettingsBindFlags.DEFAULT);
        dependent('notifications', choice('preview-style', 'Compact preview', ['App and title', 'App only', 'Generic label']),
            number('preview-seconds', 'Compact time (seconds)', 'Zero follows GNOME.'),
            number('expanded-seconds', 'Expanded time (seconds)'));
        heading('Exceptions', 'Use the exact displayed app name. Excluded apps keep their normal GNOME banners.');
        group.add(exclusion);
        dependent('notifications', exclusion);

        section('Tools', 'applications-utilities-symbolic');
        heading('File shelf', 'Temporarily collect local files, drag them into other apps or copy them to a folder.');
        toggle('file-shelf', 'Enable file shelf');
        dependent('file-shelf', number('shelf-limit', 'Maximum files', 'Applies to new additions.'),
            action('Open file shelf', 'Closing the shelf clears its list.', 'folder-open-symbolic', () => startShelf(this.path)));
        heading('Quick actions', 'Right-click the pill or use Shift + Enter.');
        toggle('clipboard-tools', 'Clipboard tools', 'Transform the current text on request. No clipboard history is collected.');
        toggle('time-action', 'Copy date and time');
        toggle('folder-actions', 'Open Downloads and Home');
        toggle('calendar-action', 'Open calendar');
        toggle('power-action', 'Show battery and time estimate');
        window.connect('close-request', () => {
            for (const id of subscriptions)
                settings.disconnect(id);
            Gtk.StyleContext.remove_provider_for_display(display, provider);
            return false;
        });
    }
}
