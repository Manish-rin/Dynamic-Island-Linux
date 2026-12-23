
// Appended only to the disposable test copy by shell.sh.
import Shell from 'gi://Shell';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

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
        const height = ['volume', 'brightness', 'muted', 'connected', 'notification'].includes(name) ? 65 : 215;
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
    const tray = Main.messageTray;
    const source = new MessageTray.Source({title: 'Calendar', iconName: 'x-office-calendar-symbolic'});
    tray.add(source);
    function message(title, params = {}) {
        return new MessageTray.Notification({
            source, title, body: 'Starts in 10 minutes · 10:30 – 11:00\nDesign studio, second floor',
            ...params,
        });
    }

    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
    settings.set_boolean('show-banners', false);
    const quiet = message('Private reminder');
    source.addNotification(quiet);
    await wait(250);
    check(!ext._preview.status && !tray.visible && !quiet.acknowledged, 'Do Not Disturb stays silent');
    settings.set_boolean('show-banners', true);
    const reminder = message('Team review');
    let snoozed = false;
    reminder.addAction('Snooze', () => { snoozed = true; });
    reminder.addAction('View event', () => {});
    source.addNotification(reminder);
    await wait(450);
    check(ext._text.text === 'Calendar · Team review' && !tray._banner.visible,
        'Compact preview replaces the regular banner');
    reminder.title = 'Design review';
    await wait(300);
    check(ext._text.text === 'Calendar · Design review', 'Live title update');
    await shot('notification');
    await click(ext._pill);
    check(tray._banner?.visible && tray._banner.expanded && !date.menu.isOpen,
        'Click expands the original notification');
    await shot('notification-expanded');
    await click(tray._banner._buttonBox.get_first_child());
    check(snoozed && !ext._preview.status && ext._text.text === ext._clock.clock,
        'App action runs and the clock returns');

    const second = message('Upcoming meeting');
    source.addNotification(second);
    await wait(350);
    date.grab_key_focus();
    await key(Clutter.KEY_Return);
    check(tray._banner?.visible && tray._banner.expanded, 'Enter expands the preview');
    await key(Clutter.KEY_Escape);
    check(!ext._preview.status && source.notifications.includes(second),
        'Escape keeps the notification in history');
    second.destroy();
    await wait(300);
    const urgent = message('Urgent', {urgency: MessageTray.Urgency.CRITICAL});
    source.addNotification(urgent);
    await wait(300);
    check(!ext._preview.status && tray._banner?.visible && tray._banner.expanded,
        'Critical notifications remain native');
    urgent.destroy();
    await wait(300);
    const monitor = Main.layoutManager.primaryMonitor;
    const original = Object.getOwnPropertyDescriptor(monitor, 'inFullscreen');
    Object.defineProperty(monitor, 'inFullscreen', {value: true, configurable: true});
    const delayed = message('Queued in fullscreen');
    source.addNotification(delayed);
    await wait(350);
    check(!ext._preview.status && !tray.visible && tray.queueCount === 1,
        'Fullscreen leaves the queue with GNOME');
    if (original)
        Object.defineProperty(monitor, 'inFullscreen', original);
    else
        delete monitor.inFullscreen;
    tray._updateState();
    await wait(350);
    check(ext._text.text === 'Calendar · Queued in fullscreen', 'Preview after leaving fullscreen');
    settings.set_boolean('show-banners', false);
    await wait(350);
    check(!ext._preview.status && !tray.visible, 'Turning on Do Not Disturb clears the preview');
    settings.set_boolean('show-banners', true);
    pointer.notify_absolute_motion(now(), 1500, 800);
    await wait(100);
    const temporary = message('Temporary', {isTransient: true});
    source.addNotification(temporary);
    await wait(4800);
    check(!ext._preview.status && !source.notifications.includes(temporary),
        'Native timeout removes a transient notification');
    const first = message('First');
    const next = message('Next');
    source.addNotification(first);
    source.addNotification(next);
    await wait(350);
    check(ext._text.text === 'Calendar · First' && tray.queueCount === 1,
        'Queued notifications wait their turn');
    first.destroy();
    await wait(400);
    check(ext._text.text === 'Calendar · Next' && tray.queueCount === 0,
        'Withdrawing a notification advances the queue');
    Main.overview.show();
    await wait(550);
    check(!ext._preview.status && ext._text.text === ext._clock.clock,
        'Overview clears an active preview');
    Main.overview.hide();
    await wait(550);
    const other = new MessageTray.Source({title: 'Sample'});
    tray.add(other);
    other.addNotification(new MessageTray.Notification({source: other, title: 'Closing'}));
    await wait(350);
    other.destroy();
    await wait(350);
    check(!ext._preview.status && !tray.visible, 'App exit clears the preview');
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
    const playing = message('While playing');
    source.addNotification(playing);
    await wait(350);
    check(ext._text.text === 'Calendar · While playing', 'Notification takes priority over media');
    osd.showAll(speaker, null, 0.6);
    check(ext._text.text === '60%', 'Level takes priority over notification');
    await click(ext._pill);
    check(ext._text.text === 'Calendar · While playing' && !tray._banner.visible,
        'Clicking a level restores the title before expanding');
    osd.hideAll();
    await wait(250);
    await click(ext._pill);
    check(tray._banner?.expanded && !menu.isOpen, 'Notification opens instead of player');
    await click(ext._pill);
    check(!ext._preview.status && ext._text.text === player.track.title, 'Second click returns to media');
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
    const last = message('Keep me visible');
    source.addNotification(last);
    await wait(250);
    ext.disable();
    check(tray._banner?.visible && tray._banner.notification === last,
        'Disabling restores the live native banner');
    source.destroy();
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
