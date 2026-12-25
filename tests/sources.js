import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {BluetoothConnections, Players, Power, levelStatus, powerStatus, trackInfo} from '../extension/sources.js';
import {Activities, launcherInterface} from '../extension/activities.js';
import {color, transformText} from '../extension/config.js';
import {PrintJobs} from '../extension/printing.js';

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
    print('PASS ' + message);
}

function wait(ms) {
    return new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
}

async function expect(predicate, message) {
    for (let i = 0; i < 100 && !predicate(); i++)
        await wait(10);
    assert(predicate(), message);
}

function connect(name) {
    const bus = Gio.DBusConnection.new_for_address_sync(GLib.getenv('DBUS_SESSION_BUS_ADDRESS'),
        Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION,
        null, null);
    bus.call_sync('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
        'RequestName', new GLib.Variant('(su)', [name, 4]), null, 0, 1000, null);
    return bus;
}

function service(bus, iface, path, impl, properties, methods = '') {
    const xml = '<node><interface name="' + iface + '">' + methods +
        Object.entries(properties).map(([name, type]) =>
            '<property name="' + name + '" type="' + type + '" access="read"/>').join('') +
        '</interface></node>';
    const obj = Gio.DBusExportedObject.wrapJSObject(xml, impl);
    obj.export(bus, path);
    return (key, value) => {
        impl[key] = value;
        obj.emit_property_changed(key, new GLib.Variant(properties[key], value));
        obj.flush();
    };
}

function player(name, status) {
    const bus = connect('org.mpris.MediaPlayer2.' + name);
    const calls = [];
    const change = service(bus, 'org.mpris.MediaPlayer2.Player', '/org/mpris/MediaPlayer2', {
        PlaybackStatus: status, Volume: 0.5,
        Metadata: {'xesam:title': new GLib.Variant('s', name)},
        CanPlay: true, CanPause: true, CanGoPrevious: false, CanGoNext: true, CanControl: true,
        PlayPause() { calls.push('PlayPause'); },
        Next() { calls.push('Next'); },
        Previous() { calls.push('Previous'); },
    }, {
        PlaybackStatus: 's', Volume: 'd', Metadata: 'a{sv}', CanPlay: 'b', CanPause: 'b',
        CanControl: 'b', CanGoNext: 'b', CanGoPrevious: 'b',
    }, '<method name="PlayPause"/><method name="Previous"/><method name="Next"/>');
    return {calls, change, close: () => bus.close_sync(null)};
}

const headset = {alias: 'Stereo Buds', connected: true, get_object_path: () => '/dev/1'};
const mouse = {name: 'Mouse', connected: false, get_object_path: () => '/dev/2'};
const devices = [headset, mouse];
const bluetooth = new BluetoothConnections({getDevices: () => devices});
assert(!bluetooth.update(), 'Existing Bluetooth connections are silent');
headset.alias = 'Studio\nBuds';
assert(!bluetooth.update(), 'Renaming does not announce another connection');
headset.connected = false;
assert(bluetooth.update().text === 'Disconnected · Studio Buds', 'Disconnect uses latest name');
assert(!bluetooth.update(), 'Ignore duplicate Bluetooth signals');
mouse.connected = true;
assert(bluetooth.update().text === 'Connected · Mouse', 'Connect uses device name without alias');
headset.connected = true;
mouse.connected = false;
assert(bluetooth.update().text === '1 connected · 1 disconnected', 'Concurrent device swap');
mouse.connected = true;
mouse.alias = mouse.name = 'AB:12:CD:34:EF:56';
assert(bluetooth.update().text === 'Connected · Bluetooth device', 'Hide raw address');
devices.length = 0;
assert(bluetooth.update().text === 'Disconnected · 2 devices', 'Adapter off groups disconnections');
devices.push(headset);
assert(bluetooth.update().mode === 'connected', 'New connected device');
devices.pop();
assert(bluetooth.update().text === 'Disconnected · Studio Buds', 'Removal retains last known name');

const sun = 'display-brightness-symbolic';
const volume = 'audio-volume-medium-symbolic';
assert(levelStatus(sun, 0).text === '0%', 'Minimum brightness');
assert(levelStatus(sun, 0.618).text === '62%', 'Brightness percentage');
assert(levelStatus(sun, 1.5).value === 1, 'Brightness capped');
assert(levelStatus(volume, 0.4, -1).maximum === 1, 'Default volume scale');
assert(levelStatus('audio-volume-muted-symbolic', null).text === 'Muted', 'Mute without a level');
assert(levelStatus('audio-volume-overamplified-symbolic', 1.37, 1.5).text === '137%',
    'Above-normal volume');
assert([undefined, NaN, -1, null, Infinity].every(value => levelStatus(volume, value) === null),
    'Missing or invalid levels stay with GNOME');
assert(['keyboard-brightness-symbolic', 'microphone-sensitivity-high-symbolic', undefined]
    .every(name => levelStatus(name, 0.35) === null), 'Unrelated feedback stays with GNOME');

assert(trackInfo({'xesam:title': 5, 'xesam:artist': false}).title === 'Now playing', 'Invalid metadata');
assert(trackInfo({'mpris:artUrl': 'https://example.org/a'}).art === null, 'Ignore remote art');
assert(trackInfo({'mpris:artUrl': 'file:///tmp/a'}).art === 'file:///tmp/a', 'Local artwork');
assert(powerStatus(false, 4, 100).text === 'Plugged in · 100%', 'Full battery');
assert(powerStatus(true, 2, NaN).text === 'On battery', 'No invalid percentage');
assert(powerStatus(false, 1, 42, 4560).estimate === '1h 16m to full', 'Charging estimate');
assert(powerStatus(true, 2, 18, 600).estimate === '10m left', 'Remaining runtime');
assert(!powerStatus(false, 4, 100, 200).estimate && !powerStatus(false, 1, 84, 0).estimate,
    'Skip unavailable or obsolete estimates');
assert(color('red; width: 100px', '#ffffff') === '#ffffff', 'Reject invalid custom colors');
assert(transformText('trim', '  A  B ') === 'A  B' && transformText('line', '  A\n B ') === 'A B',
    'Clipboard tools preserve or flatten internal whitespace');

const options = {downloads: true, transfers: true, 'watch-downloads': false};
let refreshes = 0, lastValue;
const activity = new Activities({get_boolean: k => !!options[k]}, () => {
    refreshes++;
    lastValue = activity.status?.value;
});
assert(!activity._owners.size, 'No sender watches while idle');
const reporter = connect('org.example.TestTransfers');
function report(id, dict) {
    reporter.emit_signal(null, '/example', launcherInterface, 'Update',
        new GLib.Variant('(sa{sv})', ['application://' + id + '.desktop', dict]));
}
report('firefox', {'progress-visible': new GLib.Variant('b', true)});
report('firefox', {progress: new GLib.Variant('d', 0.56)});
await expect(() => activity.status?.value === 0.56, 'Merge partial download progress');
await wait(120);
const beforeBurst = refreshes;
for (let i = 1; i <= 100; i++)
    activity.update(reporter.get_unique_name(), 'application://firefox.desktop', {progress: i / 200});
await wait(130);
assert(refreshes > beforeBurst && refreshes - beforeBurst <= 2 && lastValue === 0.5,
    'A burst of 100 progress reports renders at most twice and preserves the latest value');
report('firefox', {progress: new GLib.Variant('d', 0.56)});
await expect(() => activity.status?.value === 0.56, 'Reporter resumes normally after a burst');
options.downloads = false;
assert(!activity.status, 'Disabled downloads skip existing activities');
options.downloads = true;
report('org.gnome.Nautilus', {'progress-visible': new GLib.Variant('b', true),
    progress: new GLib.Variant('d', 1.1)});
await expect(() => activity.status?.value === 1 && activity.status.text.includes('+1'),
    'Bound concurrent file transfer progress');
report('org.gnome.Nautilus', {'progress-visible': new GLib.Variant('b', false)});
await expect(() => activity.status?.value === 0.56, 'Transfer completion restores another activity');
reporter.close_sync(null);
await expect(() => !activity.status, 'Sender exit clears progress');
assert(!activity._owners.size && !activity._pending, 'No leftover progress watches or timers');
const temp = GLib.dir_make_tmp('panelark-download-XXXXXX');
const partial = temp + '/sample.part';
GLib.file_set_contents(partial, 'first');
await wait(70);
assert(!activity.status, 'Downloads folder monitoring defaults off');
options['watch-downloads'] = true;
activity.configure(temp);
GLib.file_set_contents(partial, 'more');
await expect(() => activity.status?.text.includes(GLib.format_size(4)), 'Local partial file shows byte count');
Gio.File.new_for_path(partial).move(Gio.File.new_for_path(temp + '/sample'), Gio.FileCopyFlags.NONE, null, null);
await expect(() => !activity.status, 'Rename retires partial download');
const localSender = Gio.DBus.session.get_unique_name();
activity.update(localSender, 'firefox.desktop', {'progress-visible': true, progress: 0});
activity.update(localSender, 'firefox.desktop', {progress: 0.1});
activity.update(localSender, 'firefox.desktop', {progress: 1});
assert(!activity._pending && lastValue === 1, 'Completion bypasses the progress timer');
activity.update(localSender, 'firefox.desktop', {progress: 0.2});
assert(activity._pending && activity._owners.size === 1, 'Intermediate progress has one watch and timer');
const atShutdown = refreshes;
activity.destroy();
await wait(120);
assert(!activity._pending && !activity._owners.size && refreshes === atShutdown,
    'Disabling during a transfer cancels outstanding work');
GLib.unlink(temp + '/sample');
GLib.rmdir(temp);

const first = player('One', 'Playing');
let events = 0;
const players = new Players(() => events++);
await expect(() => players.current?.track.title === 'One', 'Existing player');
const initialEvents = events;
first.change('Volume', 0.8);
first.change('Metadata', {'xesam:title': new GLib.Variant('s', 'One')});
await wait(100);
assert(events === initialEvents, 'Ignore unused player fields and identical track details');
const second = player('Two', 'Paused');
await expect(() => events >= 2 && players.current?.track.title === 'One', 'Playing beats paused');
second.change('PlaybackStatus', 'Playing');
await expect(() => players.current?.track.title === 'Two', 'New player takes precedence');
const pinned = players.current;
players.control(pinned, 'Previous');
players.control(pinned, 'PlayPause');
players.control(pinned, 'Next');
await expect(() => second.calls.join() === 'PlayPause,Next' && !first.calls.length, 'Capabilities and routing');
second.change('PlaybackStatus', 'Paused');
await expect(() => players.current?.track.title === 'One', 'Return to first player');
first.change('PlaybackStatus', 'Stopped');
await expect(() => players.current === pinned, 'Paused source remains available');
second.close();
await expect(() => !pinned.active && !players.current, 'Player exit');
players.control(pinned, 'Next');
players.destroy();
const count = events;
first.change('PlaybackStatus', 'Playing');
await wait(60);
assert(events === count, 'No late callbacks');
first.close();

let changes = 0;
const bus = connect('org.freedesktop.UPower');
const ac = service(bus, 'org.freedesktop.UPower', '/org/freedesktop/UPower',
    {OnBattery: true}, {OnBattery: 'b'});
const battery = service(bus, 'org.freedesktop.UPower.Device', '/org/freedesktop/UPower/devices/DisplayDevice',
    {State: 2, IsPresent: true, Percentage: 72.2}, {State: 'u', IsPresent: 'b', Percentage: 'd'});
let chargeEvents = 0;
const power = new Power(() => changes++, Gio.DBus.session, () => chargeEvents++);
await expect(() => power.status?.text === 'On battery · 72%' && !changes &&
    power.onBattery && chargeEvents === 1, 'Initial battery updates animation policy without a notice');
chargeEvents = 0;
ac('OnBattery', false);
battery('State', 1);
await expect(() => changes === 1 && power.status.text === 'Charging · 72%' &&
    power.charging && !power.onBattery && chargeEvents >= 1, 'Charging');
chargeEvents = 0;
battery('Percentage', 73.5);
await expect(() => changes === 1 && power.status.text === 'Charging · 74%', 'Battery updates silently');
battery('State', 4);
await expect(() => !power.charging && changes === 1 && chargeEvents === 1,
    'Full battery ends charging without an AC event');
battery('State', 1);
await expect(() => power.charging && chargeEvents === 2, 'Charging resumes without unplugging');
ac('OnBattery', true);
ac('OnBattery', false);
await expect(() => changes === 3 && !power.status.onBattery, 'Rapid disconnect and reconnect');
power.destroy();
bus.close_sync(null);

// A real child process and a private bus, without touching a printer.
const dir = GLib.dir_make_tmp('panelark-print-XXXXXX');
const helper = dir + '/print-status.py';
const spooler = connect('org.example.Spooler');
let updates = 0;
const settingsForPrint = {get_boolean: () => true, get_uint: () => 1};
GLib.file_set_contents(helper, 'print("[]")');
const monitor = new PrintJobs(dir, settingsForPrint, () => updates++, Gio.DBus.session, () => true);
function emitJob(state) {
    GLib.file_set_contents(helper, 'print("[[5,' + state + ',100]]")');
    spooler.emit_signal(null, '/org/cups/cupsd/Notifier', 'org.cups.cupsd.Notifier',
        'JobState', new GLib.Variant('(s)', ['ignored']));
}
try {
    await expect(() => updates === 1 && !monitor.status, 'Quiet print snapshot');
    emitJob(3);
    emitJob(5);
    await expect(() => monitor.status?.text === 'Printing', 'Print event triggers a fresh snapshot');
    assert(updates === 2, 'Print signal burst is coalesced');
    emitJob(9);
    await expect(() => monitor.status?.kind === 'printed', 'Completion replaces active print state');
    const timer = monitor._timeout;
    emitJob(9);
    await expect(() => updates === 4 && monitor._timeout === timer, 'Repeated job does not replay completion');
    await expect(() => !monitor.status, 'Print completion expires');
    emitJob(3);
    await expect(() => monitor.status?.text === 'Print queued', 'A new queue event resumes monitoring');
    monitor.destroy();
    assert(!monitor._poll && !monitor._signal && !monitor.status, 'Print monitor cleans up');
} finally {
    monitor.destroy();
    spooler.close_sync(null);
    GLib.unlink(helper);
    GLib.rmdir(dir);
}
