import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Adw from 'gi://Adw?version=1';
import Gtk from 'gi://Gtk?version=4.0';
import Gdk from 'gi://Gdk?version=4.0';

async function screenshot(widget, name) {
    await wait(450);
    const snapshot = new Gtk.Snapshot();
    const paint = new Gtk.WidgetPaintable({widget});
    paint.snapshot(snapshot, widget.get_width(), widget.get_height());
    const node = snapshot.to_node();
    const texture = widget.get_renderer().render_texture(node, null);
    texture.save_to_png(GLib.get_home_dir() + '/' + name + '.png');
}

function check(ok, label) {
    if (!ok)
        throw new Error(label);
    print('PASS ' + label);
}

const wait = ms => new Promise(resolve => GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, ms, resolve));
function* children(widget) {
    yield widget;
    for (let child = widget.get_first_child(); child; child = child.get_next_sibling())
        yield* children(child);
}

Adw.init();
Gio.resources_register(Gio.Resource.load('/usr/share/gnome-shell/org.gnome.Shell.Extensions.src.gresource'));
const uuid = 'dynamic-island@manish-singh.local';
const path = GLib.get_user_data_dir() + '/gnome-shell/extensions/' + uuid;
const dir = Gio.File.new_for_path(path);
const module = await import(dir.get_child('prefs.js').get_uri());
const metadata = JSON.parse(new TextDecoder().decode(dir.get_child('metadata.json').load_contents(null)[1]));
const prefs = new module.default({...metadata, dir, path});
const win = new Adw.PreferencesWindow();
prefs.fillPreferencesWindow(win);
win.present();
await wait(400);
const s = prefs.getSettings();
check([...children(win)].some(w => w instanceof Adw.PreferencesGroup &&
    w.title === 'Panelark  ·  v' + metadata['version-name']), 'Preferences show the public version');
const rows = [...children(win)].filter(w => w instanceof Adw.PreferencesRow);
check(rows.length >= 50, 'Built preferences for all features');
const row = name => rows.find(w => w.title === name);
await screenshot(win, 'preferences');
win.set_visible_page(row('Pill theme').get_ancestor(Adw.PreferencesPage.$gtype));
await screenshot(win, 'appearance');
win.set_visible_page(row('Idle clock').get_ancestor(Adw.PreferencesPage.$gtype));
await screenshot(win, 'motion');
await screenshot(win, 'motion-later');
const frame = name => GLib.file_get_contents(GLib.get_home_dir() + '/' + name + '.png')[1];
const firstFrame = frame('motion');
const laterFrame = frame('motion-later');
check(firstFrame.some((byte, i) => laterFrame[i] !== byte), 'Live previews animate before changing a setting');
row('Save power on battery').active = false;
check(!s.get_boolean('battery-saver'), 'Battery setting updates GSettings');
const menus = ['Idle clock', 'Charging', 'Music playback', 'Downloads', 'File transfers', 'Printing', 'Print completed'];
for (const index of [1, 2, 3, 0]) {
    for (const name of menus)
        row(name).selected = index;
    await wait(180);
    check(['idle', 'charging', 'music', 'download', 'transfer', 'printing', 'printed'].every(k =>
        s.get_uint('animate-' + k) === index), 'Animation styles update together, choice ' + index);
    if (index === 1 || index === 2)
        await screenshot(win, 'motion-' + index);
}
win.set_visible_page(row('Open cards automatically').get_ancestor(Adw.PreferencesPage.$gtype));
await screenshot(win, 'alerts');
row('Open cards automatically').active = false;
row('Card width (px)').value = 430;
row('Print job updates').active = false;
check(!s.get_boolean('auto-expand') && s.get_uint('card-width') === 430 &&
    !s.get_boolean('printing'), 'Notification and print controls');
win.set_visible_page(row('Time format').get_ancestor(Adw.PreferencesPage.$gtype));
row('Show seconds').active = true;
row('Time format').selected = 2;
row('Minimum width').value = 77;
check(s.get_boolean('clock-seconds') && s.get_uint('clock-format') === 2 &&
    s.get_uint('min-width') === 77, 'Widget changes reach GSettings');
s.reset('min-width');
check(row('Minimum width').value === 48, 'Reset reaches widgets');
row('Restore defaults').emit('activated');
await wait(300);
win.visible_dialog.emit('response', 'reset');
check(!s.get_boolean('clock-seconds') && !s.get_uint('clock-format') &&
    s.get_boolean('battery-saver'), 'Restore defaults');
win.close();
await wait(200);
const {ShelfWindow, dragContent} = await import(dir.get_child('shelfWindow.js').get_uri());
const {Activities, shelfId} = await import(dir.get_child('activities.js').get_uri());
const app = new Adw.Application({application_id: 'org.example.PanelarkTest'});
app.register(null);
const shelf = new ShelfWindow(app, s);
shelf.window.present();
const home = Gio.File.new_for_path(GLib.get_home_dir());
const dest = home.get_child('Copies');
dest.make_directory(null);
const docs = home.get_child('Documents');
docs.make_directory(null);
const sample = docs.get_child('Project notes.txt');
const other = docs.get_child('Design brief.pdf');
GLib.file_set_contents(sample.get_path(), 'original');
GLib.file_set_contents(other.get_path(), 'example');
GLib.file_set_contents(dest.get_child('Project notes.txt').get_path(), 'existing');
check(dragContent([sample]).ref_formats().contain_gtype(Gdk.FileList.$gtype), 'Drag exports a file list');
const drop = Gdk.FileList.new_from_array([sample, other]);
shelf.target.emit('drop', drop, 1, 1);
await wait(300);
check(shelf.files.size === 2, 'Drop accepts local files');
await shelf.add([sample, dest]);
check(shelf.files.size === 2, 'Reject duplicates and folders');
shelf._refresh();
await screenshot(shelf.window, 'shelf');
const copyPath = [...children(shelf.list)].find(w => w.tooltip_text === 'Copy path');
copyPath.emit('clicked');
const cb = shelf.window.get_clipboard();
const copiedPath = await new Promise(resolve => cb.read_text_async(null, (clip, res) =>
    resolve(clip.read_text_finish(res))));
check(copiedPath === sample.get_path(), 'Shelf copies the selected path');
let progress = false;
const activities = new Activities(s, () => { progress ||= !!activities.status; });
await shelf.copyTo(dest);
await wait(200);
check(progress && !activities.status, 'Live shelf progress reaches the desktop bus and clears');
check(dest.get_child('Design brief.pdf').query_exists(null) &&
    new TextDecoder().decode(dest.get_child('Project notes.txt').load_contents(null)[1]) === 'existing',
    'Copy preserves conflicting files');
shelf.clear();
check(!shelf.files.size && sample.query_exists(null), 'Clearing shelf keeps originals');
shelf.window.close();
activities.destroy();
await wait(100);
const {startShelf} = await import(dir.get_child('config.js').get_uri());
const hasShelf = () => Gio.DBus.session.call_sync('org.freedesktop.DBus', '/org/freedesktop/DBus',
    'org.freedesktop.DBus', 'NameHasOwner', new GLib.Variant('(s)', [shelfId]),
    null, Gio.DBusCallFlags.NONE, 1000, null).deepUnpack()[0];
startShelf(path);
for (let i = 0; i < 30 && !hasShelf(); i++)
    await wait(100);
await wait(350);
check(hasShelf(), 'Standalone shelf launches from the installed ZIP');
s.set_boolean('file-shelf', false);
Gio.Settings.sync();
for (let i = 0; i < 30 && hasShelf(); i++)
    await wait(100);
check(!hasShelf(), 'Turning off the shelf closes its helper');
print('GTK PASS');
