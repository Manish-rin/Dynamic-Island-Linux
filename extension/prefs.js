import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {appearance, color, startShelf} from './config.js';
import {effects, paintEffect, palette} from './effects.js';

export default class PanelarkPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(880, 740);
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
        heading('Panelark  ·  v' + this.metadata['version-name'],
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
        section('Motion', 'media-playlist-repeat-symbolic');
        heading('Animated icons', 'Choose a style for each activity. Select Off to keep that activity still.');
        const samples = [];
        const motionPage = page;
        const gtk = Gtk.Settings.get_default();
        let colors, speed, timer = 0, mapped = false;
        const redraw = () => {
            for (const sample of samples)
                sample.queue_draw();
        };
        const refresh = () => {
            colors = palette(appearance(settings));
            speed = settings.get_uint('motion-speed') / 100;
            const play = mapped && gtk.gtk_enable_animations &&
                settings.get_uint('animation-ms') > 0 && settings.get_boolean('show-icons');
            if (play && !timer) {
                timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
                    redraw();
                    return GLib.SOURCE_CONTINUE;
                });
            } else if (!play && timer) {
                GLib.Source.remove(timer);
                timer = 0;
            }
            redraw();
        };
        for (const [kind, {title, styles}] of Object.entries(effects)) {
            const row = choice('animate-' + kind, title, [...styles.map(style => style.name), 'Off']);
            const sample = new Gtk.DrawingArea({content_width: 60, content_height: 32, valign: Gtk.Align.CENTER});
            sample.set_draw_func((_area, cr, w, h) => {
                const paint = styles[row.selected]?.paint;
                const light = colors.light;
                cr.setSourceRGB(...(light ? [0.9, 0.9, 0.95] : [0.06, 0.06, 0.09]));
                cr.arc(h / 2, h / 2, h / 2, Math.PI / 2, 1.5 * Math.PI);
                cr.arc(w - h / 2, h / 2, h / 2, 1.5 * Math.PI, 2.5 * Math.PI);
                cr.fill();
                if (!paint) {
                    cr.setSourceRGBA(...colors.shine, 0.6);
                    cr.rectangle(w / 2 - 5, h / 2 - 1, 10, 2);
                    cr.fill();
                    return;
                }
                const time = timer ? GLib.get_monotonic_time() * speed / 1e6 : 0.4;
                cr.translate((w - 33) / 2, (h - 22) / 2);
                paintEffect(cr, 33, 22, paint, kind === 'idle' ? time % 2.6 : time, colors);
            });
            row.add_prefix(sample);
            samples.push(sample);
        }
        heading('Timing', 'Previews skip the idle rest. Hidden icons, zero transition time or reduced motion pause the animations.');
        toggle('battery-saver', 'Save power on battery',
            'Draw fewer frames for activity icons and reminders while unplugged. Animation speed stays the same.');
        number('motion-speed', 'Animation speed (%)', '100% is the default pace.', 10);
        number('idle-rest', 'Rest between idle loops (seconds)', 'Set to zero for continuous motion.');
        number('animation-ms', 'Pill transition time (ms)', 'Zero disables all motion in the pill.', 10);
        watch('changed', refresh);
        const gtkSignal = gtk.connect('notify::gtk-enable-animations', refresh);
        motionPage.connect('map', () => {
            mapped = true;
            refresh();
        });
        motionPage.connect('unmap', () => {
            mapped = false;
            refresh();
        });
        refresh();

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

        heading('Printing', 'Follow your local CUPS queue. Document names stay private. Requires python3-cups.');
        toggle('printing', 'Print job updates');
        dependent('printing', toggle('print-active', 'Show queued and active jobs'),
            toggle('print-result', 'Show completion, cancellation and failure'),
            number('print-seconds', 'Result duration (seconds)'));

        section('Alerts', 'preferences-system-notifications-symbolic');
        heading('Notification cards', 'GNOME controls Do Not Disturb, sounds and per-app permissions.');
        toggle('notifications', 'Expandable previews', 'Turn off to use standard GNOME banners.');
        dependent('notifications',
            toggle('auto-expand', 'Open cards automatically', 'Turn off for a compact preview that expands on click.'),
            toggle('card-stack', 'Stack notifications', 'Browse pending messages with the arrows on the card.'),
            number('card-width', 'Card width (px)', '', 10),
            number('card-lines', 'Maximum message lines'),
            choice('card-animation', 'Opening animation', ['Spring', 'Slide', 'Fade', 'None']),
            toggle('card-icon', 'Show app icon'),
            toggle('card-actions', 'Show action buttons'));
        heading('Reading time');
        number('expanded-seconds', 'Expanded time (seconds)');
        number('preview-seconds', 'Compact time (seconds)', 'Zero follows GNOME.');
        toggle('extra-reading', 'Give longer messages more time', 'Adds up to 15 seconds.');
        toggle('card-hover', 'Pause while the pointer is over the card');
        heading('Missed notifications', 'Review alerts from the dot on the pill. Counts reflect pending desktop alerts.');
        toggle('reminders', 'Show a reminder');
        dependent('reminders', toggle('reminder-count', 'Include pending count'),
            toggle('reminder-pulse', 'Gently pulse the reminder'));
        heading('Accents', 'Defaults cover WhatsApp, Telegram, Gmail and Discord. Other apps use your accent color.');
        toggle('card-glow', 'Fade in a colored outline');
        toggle('app-colors', 'Use app colors');
        const colorsEntry = new Adw.EntryRow({title: 'Custom colors (e.g. Calendar=#52C8FF, Mail=#B796FF)'});
        settings.bind('card-accents', colorsEntry, 'text', Gio.SettingsBindFlags.DEFAULT);
        group.add(colorsEntry);
        dependent('app-colors', colorsEntry);

        section('Privacy', 'preferences-system-privacy-symbolic');
        heading('Screen sharing');
        toggle('presentation', 'Presentation mode',
            'Keep the clock visible. Hide activity titles and send ordinary banners to history. Critical alerts still appear.');
        toggle('hide-fullscreen', 'Hide cards in fullscreen', 'GNOME may defer new banners until fullscreen ends.');
        heading('Message content', 'App-only and generic previews also hide the message and action labels.');
        choice('preview-style', 'Notification detail', ['App and title', 'App only', 'Generic label']);
        toggle('card-body', 'Show message text');
        const exclusion = new Adw.EntryRow({title: 'Excluded app names, separated by commas'});
        settings.bind('excluded-apps', exclusion, 'text', Gio.SettingsBindFlags.DEFAULT);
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
            gtk.disconnect(gtkSignal);
            if (timer)
                GLib.Source.remove(timer);
            timer = 0;
            for (const id of subscriptions)
                settings.disconnect(id);
            Gtk.StyleContext.remove_provider_for_display(display, provider);
            return false;
        });
    }
}
