import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import {shelfId} from './activities.js';
import {ShelfWindow} from './shelfWindow.js';

const schemas = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('schemas');
const source = Gio.SettingsSchemaSource.new_from_directory(schemas.get_path(),
    Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.panelark', false)});
const app = new Adw.Application({application_id: shelfId});
app.connect('activate', () => {
    if (!settings.get_boolean('file-shelf'))
        return;
    const window = app.active_window ?? new ShelfWindow(app, settings).window;
    window.present();
});
app.run([]);
