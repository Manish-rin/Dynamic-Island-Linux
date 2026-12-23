
// Appended only to the disposable test copy by shell.sh.
import Shell from 'gi://Shell';

async function smoke(ext) {
    const wait = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        resolve();
        return GLib.SOURCE_REMOVE;
    }));
    const seat = global.stage.context.get_backend().get_default_seat();
    const pointer = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const keys = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const now = () => GLib.get_monotonic_time();
    function check(ok, message) {
        console.log(ok ? 'ISLAND OK' : 'ISLAND FAIL', message);
    }

    async function click(actor) {
        const [x, y] = actor.get_transformed_position();
        pointer.notify_absolute_motion(now(), x + actor.width / 2, y + actor.height / 2);
        await wait(60);
        pointer.notify_button(now(), 1, Clutter.ButtonState.PRESSED);
        await wait(50);
        pointer.notify_button(now(), 1, Clutter.ButtonState.RELEASED);
        await wait(300);
    }

    async function key(symbol) {
        keys.notify_keyval(now(), symbol, Clutter.KeyState.PRESSED);
        await wait(40);
        keys.notify_keyval(now(), symbol, Clutter.KeyState.RELEASED);
        await wait(300);
    }

    async function shot(name) {
        const file = Gio.File.new_for_path(GLib.get_home_dir() + '/' + name + '.png');
        const stream = file.replace(null, false, Gio.FileCreateFlags.NONE, null);
        const height = ['volume', 'brightness', 'muted', 'connected'].includes(name) ? 65 : 215;
        await new Shell.Screenshot().screenshot_area(720, 0, 480, height, stream);
        stream.close(null);
    }

    Main.overview.hide();
    await wait(800);
    const date = ext._date;
    const clock = date._clockDisplay;
    const menu = ext._card.menu;
    const osd = Main.osdWindowManager;
    const primary = Main.layoutManager.primaryIndex;
    const native = osd._osdWindows[primary];
    const speaker = Gio.Icon.new_for_string('audio-volume-high-symbolic');
    const sun = Gio.Icon.new_for_string('display-brightness-symbolic');
    const mute = Gio.Icon.new_for_string('audio-volume-muted-symbolic');
    const player = {
        active: true, playing: true, track: {title: 'Afterglow', artist: 'Mira Vale', art: null},
        actions: {Previous: true, PlayPause: true, Next: true}, cancel: new Gio.Cancellable(),
    };
    const [left] = ext._pill.get_transformed_position();
    check(Math.abs(left + ext._pill.width / 2 - 960) < 2 && ext._text.text === ext._clock.clock, 'Centered time');
    await shot('idle');
    check(!!ext._bluetooth && !ext._btNotice, 'GNOME Bluetooth client attached silently');
    const bluetoothClient = Main.panel.statusArea.quickSettings._bluetooth._client;
    const buds = {alias: 'Studio Buds', connected: false, get_object_path: () => '/test/buds'};
    ext._bluetooth = new BluetoothConnections({getDevices: () => [buds]});
    buds.connected = true;
    ext._bluetoothChanged();
    buds.connected = false;
    ext._bluetoothChanged();
    await wait(400);
    check(!ext._btNotice, 'Transient connect and disconnect coalesced');
    buds.connected = true;
    bluetoothClient.emit('devices-changed');
    await wait(630);
    check(ext._text.text === 'Connected · Studio Buds', 'Bluetooth connection in pill');
    await shot('connected');
    const expiry = ext._btExpiry;
    ext._bluetoothChanged();
    await wait(400);
    check(expiry === ext._btExpiry, 'Duplicate event does not extend the timeout');
    osd.showAll(speaker, null, 0.53);
    check(ext._text.text === '53%', 'Volume has priority over Bluetooth');
    osd.hideAll();
    check(ext._text.text === 'Connected · Studio Buds', 'Connection notice restored');
    await wait(2450);
    check(!ext._btNotice && ext._text.text === ext._clock.clock, 'Bluetooth expiry restores time');
    osd.showAll(speaker, 'Speakers', 0.4, 1);
    await wait(300);
    for (const amount of [0.52, 0.61, 0.72])
        osd.showAll(speaker, 'Speakers', amount, 1);
    await wait(260);
    check(ext._text.text === '72%' && Math.abs(ext._meter.value - 0.72) < 0.01 &&
        !native.visible, 'Repeated volume changes update a single meter');
    await shot('volume');
    osd.showOne(primary, mute, null, 0.72);
    await wait(220);
    check(ext._text.text === 'Muted' && ext._meter.value === 0, 'Mute clears the meter');
    await shot('muted');
    osd.show(sun, null, {[primary]: {level: 0.48}});
    await wait(250);
    check(ext._text.text === '48%' && ext._level?.mode === 'brightness' && !native.visible,
        'Per-monitor brightness without a duplicate OSD');
    await shot('brightness');
    await wait(1350);
    check(!ext._meter.visible && ext._text.text === ext._clock.clock, 'Level expiry restores time');
    osd.showAll(Gio.Icon.new_for_string('microphone-sensitivity-muted-symbolic'), null, 0);
    check(native.visible && !ext._level, 'Microphone uses GNOME feedback');
    osd.hideAll();
    await wait(250);
    ext._pill.hide();
    osd.showAll(speaker, null, 0.6);
    check(native.visible && !ext._level, 'Hidden pill uses GNOME feedback');
    ext._pill.show();
    osd.hideAll();
    await wait(250);
    await click(ext._pill);
    check(date.menu.isOpen, 'Idle clock opens calendar');
    await key(Clutter.KEY_Escape);
    ext._players._entries.set('demo', player);
    let command;
    ext._players.control = (p, method) => { if (p === player) command = method; };
    ext._render();
    await wait(350);
    await click(ext._pill);
    check(menu.isOpen && !date.menu.isOpen, 'Click opens player');
    await shot('active');
    buds.connected = false;
    bluetoothClient.notify('active');
    await wait(640);
    check(menu.isOpen && ext._text.text === 'Disconnected · Studio Buds',
        'Disconnect leaves the player open');
    await shot('disconnected');
    await wait(2850);
    check(menu.isOpen && ext._text.text === player.track.title, 'Disconnect expiry restores media');
    osd.showAll(speaker, null, 1.23, 1.5);
    check(menu.isOpen && ext._text.text === '123%' && ext._meter.maximum_value === 1.5,
        'Amplification leaves the media card open');
    osd.hideAll();
    check(ext._text.text === player.track.title, 'Dismissal restores media title');
    await click(ext._card.controls.PlayPause);
    check(command === 'PlayPause', 'Click PlayPause');
    await key(Clutter.KEY_Escape);
    check(!menu.isOpen, 'Escape closes card');
    date.grab_key_focus();
    await key(Clutter.KEY_Return);
    check(menu.isOpen && !date.menu.isOpen, 'Keyboard opens player');
    await click(menu.box.get_first_child().get_last_child());
    check(!menu.isOpen && date.menu.isOpen, "Media calendar button");
    await key(Clutter.KEY_Escape);
    await click(ext._pill);
    player.track.title = 'An extremely long title with words that would not fit in the clock';
    player.track.artist = 'A band named after three ridiculously long streets';
    ext._render();
    await wait(360);
    await shot('long');
    check(ext._pill.width < 320, 'Long title truncated');
    player.active = false;
    ext._render();
    await wait(280);
    check(!menu.isOpen && ext._text.text === ext._clock.clock, 'Stop restores time');
    ext._powerChange();
    await wait(550);
    await shot('power');
    check(ext._showPower, 'Power event');
    osd.showAll(sun, null, 0);
    check(ext._text.text === '0%', 'Zero brightness takes priority over power');
    await wait(1650);
    check(ext._showPower && !ext._level && ext._pill.has_style_class_name('di-power'),
        'Unexpired power notice restored');
    await wait(1400);
    check(!ext._showPower && ext._text.text === ext._clock.clock, 'Power expiry');
    date.menu.close(false);
    buds.connected = true;
    ext._bluetoothChanged();
    await wait(400);
    buds.connected = false;
    ext._bluetoothChanged();
    osd.showAll(speaker, null, 0.77);
    ext.disable();
    bluetoothClient.emit('devices-changed');
    check(!ext._btPending && !ext._btExpiry && !ext._btNotice, 'Disable clears Bluetooth timers');
    osd.showAll(speaker, null, 0.2);
    check(native.visible && !ext._levelTimer, 'Disable restores GNOME OSD and cancels timeout');
    osd.hideAll();
    check(clock.visible && date.label_actor === clock && date._clickGesture.get_enabled(), 'Clock restored');
    await wait(200);
    await click(clock);
    check(date.menu.isOpen, 'Original calendar works');
    date.menu.close(false);
    ext.enable();
    console.log('ISLAND PASS');
}
