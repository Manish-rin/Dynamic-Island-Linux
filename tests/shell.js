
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

    async function click(actor, buttonNumber = 1) {
        const [x, y] = actor.get_transformed_position();
        pointer.notify_absolute_motion(now(), x + actor.width / 2, y + actor.height / 2);
        await wait(60);
        pointer.notify_button(now(), buttonNumber, Clutter.ButtonState.PRESSED);
        await wait(50);
        pointer.notify_button(now(), buttonNumber, Clutter.ButtonState.RELEASED);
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
        const height = ['volume', 'brightness', 'muted', 'connected', 'notification',
            'download', 'transfer', 'music', 'charging', 'orbit', 'clock-daylight',
            'printing', 'printed', 'reminder'].includes(name) ? 65 :
            ['auto-card', 'stack', 'notification-expanded', 'long-message'].includes(name) ? 320 : 215;
        await new Shell.Screenshot().screenshot_area(720, 0, 480, name === 'actions' ? 470 : height, stream);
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
    const config = ext._settings;
    const powerSource = ext._power;
    ext._power = {charging: false, onBattery: false, status: powerSource.status};
    ext._render();
    const motion = ext._motion;
    check(motion.kind === 'idle' && motion._timer, 'Clock orbit runs');
    await shot('orbit');
    config.set_uint('idle-rest', 0);
    let repaints = 0;
    const paintId = motion.leading.connect('repaint', () => repaints++);
    await wait(1200);
    const normal = repaints;
    ext._power.onBattery = true;
    ext._render();
    repaints = 0;
    await wait(1200);
    console.log('ISLAND 1.2s idle repaints, AC / battery', normal, repaints);
    check(motion._interval === 64 && repaints > 0 && repaints < normal,
        'Battery mode reduces redraws without pausing the animation');
    config.set_boolean('battery-saver', false);
    check(motion._interval === 45 && !motion._saving, 'Opt out of reduced frame rate');
    config.reset('battery-saver');
    config.reset('idle-rest');
    config.set_uint('motion-speed', 180);
    await wait(1650);
    repaints = 0;
    await wait(220);
    check(motion._resting && !repaints, 'No redraws during idle rest');
    motion.leading.disconnect(paintId);
    config.reset('motion-speed');
    ext._power.onBattery = false;
    ext._render();
    check(motion._interval === 45, 'AC restores normal animation rate');
    ext._power.charging = true;
    ext._render();
    await wait(390);
    check(motion.kind === 'charging' && ext._text.text === ext._clock.clock,
        'Charging animates alongside the clock');
    await shot('charging');
    config.set_uint('animate-charging', 3);
    check(motion.kind === 'idle' && !motion.trailing.visible, 'Charging animation switch');
    config.set_uint('animate-idle', 3);
    check(!motion.kind && !motion._timer, 'Static idle clock');
    config.reset('animate-idle');
    config.reset('animate-charging');
    ext._power.charging = false;
    ext._render();
    check(motion.kind === 'idle', 'Full battery returns to orbit');
    ext._pill.hide();
    check(!motion._timer, 'Hidden pill cancels motion');
    ext._pill.show();
    check(motion._timer, 'Visible pill resumes motion');
    config.set_uint('clock-format', 2);
    config.set_boolean('clock-seconds', true);
    ext._interface.set_boolean('clock-show-seconds', true);
    check(!ext._seconds, 'GNOME seconds need no extra timer');
    ext._interface.set_boolean('clock-show-seconds', false);
    check(!!ext._seconds, 'Custom seconds timer starts when required');
    ext._pill.hide();
    check(!ext._seconds, 'No seconds timer on a hidden panel');
    ext._pill.show();
    check(!!ext._seconds, 'Visible clock resumes seconds');
    config.set_uint('clock-date', 1);
    config.set_uint('theme', 1);
    config.set_uint('animation-ms', 0);
    check(!motion._timer, 'Zero transition time disables motion');
    await wait(300);
    check(/· .*[0-9]{2}:[0-9]{2}:[0-9]{2}/.test(ext._text.text) && ext._theme.light,
        'Live time, date, seconds and appearance');
    await shot('clock-daylight');
    for (const name of ['clock-format', 'clock-seconds', 'clock-date', 'theme', 'animation-ms'])
        config.reset(name);
    check(!ext._seconds && ext._text.text === ext._clock.clock, 'Restore native clock settings');
    config.set_boolean('volume', false);
    osd.showAll(speaker, null, 0.32);
    check(!ext._level && native.visible, 'Disabled volume returns to native feedback');
    osd.hideAll();
    config.reset('volume');
    await wait(300);
    await click(ext._pill, 3);
    check(ext._actions.menu.isOpen && !date.menu.isOpen, 'Right-click opens quick actions');
    await shot('actions');
    await key(Clutter.KEY_Escape);
    date.grab_key_focus();
    await key(Clutter.KEY_Menu);
    check(ext._actions.menu.isOpen, 'Keyboard opens quick actions');
    await key(Clutter.KEY_Escape);
    config.set_uint('idle-action', 1);
    await click(ext._pill);
    check(ext._actions.menu.isOpen, 'Custom idle action');
    await key(Clutter.KEY_Escape);
    config.reset('idle-action');
    await click(ext._pill, 2);
    check(ext._actions.menu.isOpen, 'Middle-click opens quick actions');
    await key(Clutter.KEY_Escape);
    const clipboard = St.Clipboard.get_default();
    clipboard.set_text(St.ClipboardType.CLIPBOARD, '  sample\n text  ');
    ext._actions.transform('line');
    await wait(150);
    const pasted = await new Promise(resolve =>
        clipboard.get_text(St.ClipboardType.CLIPBOARD, (_clip, text) => resolve(text)));
    check(pasted === 'sample text', 'On-demand clipboard transformation');
    ext._activities.update(Gio.DBus.session.get_unique_name(), 'application://firefox.desktop', {'progress-visible': true, progress: 0.42});
    await wait(300);
    check(ext._meter.visible && ext._text.text.includes('42%'), 'Application progress meter');
    await shot('download');
    check(motion.kind === 'download', 'Download arrow animation');
    ext._power.charging = true;
    ext._activities.update(Gio.DBus.session.get_unique_name(), 'application://org.gnome.Nautilus.desktop',
        {'progress-visible': true, progress: 0.62});
    await wait(400);
    check(motion.kind === 'transfer' && motion.trailing.visible, 'File transfer and charge animate together');
    await shot('transfer');
    ext._power.charging = false;
    ext._activities.update(Gio.DBus.session.get_unique_name(), 'application://org.gnome.Nautilus.desktop', {'progress-visible': false});
    config.set_boolean('downloads', false);
    check(!ext._meter.visible && ext._text.text === ext._clock.clock, 'Download toggle hides meter');
    ext._activities.update(Gio.DBus.session.get_unique_name(), 'application://firefox.desktop', {'progress-visible': false});
    config.reset('downloads');
    const printer = ext._printer;
    printer.update([[2, 3, 100]]);
    await wait(350);
    check(ext._text.text === 'Print queued' && motion.kind === 'printing', 'Queued job animates');
    printer.update([[2, 5, 100]]);
    await wait(350);
    check(ext._text.text === 'Printing' && motion.kind === 'printing', 'Processing state');
    await shot('printing');
    printer.update([[2, 9, 100]]);
    await wait(350);
    check(ext._text.text === 'Print completed' && motion.kind === 'printed', 'Confirmed print completion');
    await shot('printed');
    printer.update([[3, 7, 101]]);
    check(ext._text.text === 'Print canceled' && !motion.kind, 'Canceled print is not success');
    printer.update([[4, 8, 102]]);
    check(ext._text.text === 'Print failed', 'Failed print is not success');
    config.set_boolean('printing', false);
    check(ext._text.text === ext._clock.clock, 'Disable printing clears state');
    config.reset('printing');
    const inbox = ext._preview.inbox;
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
    config.set_boolean('presentation', true);
    check(!motion._timer, 'Presentation mode stops motion');
    const hidden = message('Sensitive title');
    source.addNotification(hidden);
    await wait(500);
    check(!tray.visible && !ext._preview.status && source.notifications.includes(hidden) &&
        ext._text.text === ext._clock.clock, 'Presentation mode keeps regular alerts in history');
    config.reset('presentation');
    config.set_string('excluded-apps', 'example, CALENDAR');
    const bypass = message('Bypass');
    source.addNotification(bypass);
    await wait(350);
    check(tray._banner?.visible && !ext._preview.status, 'Excluded apps use native banners');
    bypass.destroy();
    config.reset('excluded-apps');
    await wait(300);
    const auto = message('Project review');
    auto.addAction('Snooze', () => {});
    auto.addAction('View event', () => {});
    source.addNotification(auto);
    await wait(500);
    check(inbox.current === auto && inbox.card.actor.visible && !tray._banner.visible,
        'Auto-expand without duplicate banner');
    check(inbox.card.face.width === 380 && !inbox.card.open.has_key_focus(),
        '380px default card does not steal keyboard focus');
    await shot('auto-card');
    const queued = message('Study group');
    source.addNotification(queued);
    await wait(350);
    check(inbox.card.next.visible && inbox.card.layers[0].visible, 'Layered navigation');
    await shot('stack');
    await click(inbox.card.next);
    check(inbox.current === queued, 'Step to next alert');
    await click(inbox.card.prev);
    check(inbox.current === auto, 'Step to previous alert');
    queued.destroy();
    await key(Clutter.KEY_Escape);
    await wait(250);
    check(!inbox.current && inbox.badge.visible && source.notifications.includes(auto),
        'Escape collapses card to persistent reminder');
    await shot('reminder');
    ext._power.onBattery = true;
    ext._render();
    await wait(320);
    check(motion._pulse && !inbox.badge.get_transition('opacity') && inbox.badge.opacity < 255,
        'Battery reminder shares the animation timer');
    config.set_boolean('reminder-pulse', false);
    check(!motion._pulse && inbox.badge.opacity === 255, 'Disabling pulse leaves a steady reminder');
    config.reset('reminder-pulse');
    ext._power.onBattery = false;
    ext._render();
    check(!motion._pulse && motion._nativePulse, 'Return to native pulse on AC');
    await click(inbox.badge);
    check(inbox.current === auto && inbox.reviewing, 'Badge opens pending notification');
    await click(ext._pill);
    check(!inbox.current && inbox.badge.visible, 'Closing review preserves the reminder');
    await click(inbox.badge);
    await click(inbox.card.seen);
    check(!inbox.current && !inbox.badge.visible && source.notifications.includes(auto),
        'Review keeps the notification in history');
    config.set_uint('expanded-seconds', 2);
    config.set_uint('card-lines', 3);
    config.set_uint('card-width', 420);
    config.set_string('card-accents', 'Calendar=#41c6ef');
    const long = message('Planning notes', {body: 'Bring the updated drawings to the review. '.repeat(12)});
    source.addNotification(long);
    await wait(450);
    check(inbox.card.face.width === 420 && inbox._remaining > 2000 &&
        inbox.card.app.style.includes('#41c6ef'), 'Custom color, width and extra reading time');
    check(inbox.card.body.height <= 65, 'Long message respects three-line limit');
    await shot('long-message');
    config.set_boolean('card-body', false);
    check(!inbox.card.body.visible && !inbox.card.body.text, 'Private body is hidden');
    config.reset('card-body');
    config.reset('card-width');
    config.reset('card-lines');
    config.reset('card-accents');
    config.set_boolean('extra-reading', false);
    pointer.notify_absolute_motion(now(), 960, 96);
    await wait(2350);
    check(inbox.current === long && inbox.card.actor.hover, 'Hover pauses reading time');
    pointer.notify_absolute_motion(now(), 1450, 620);
    await wait(2350);
    check(!inbox.current && inbox.badge.visible, 'Timeout leaves a pending reminder');
    await click(inbox.badge);
    await click(inbox.card.dismiss);
    check(!source.notifications.includes(long) && !inbox.badge.visible, 'Close button dismisses alert');
    config.reset('extra-reading');
    config.reset('expanded-seconds');
    let opened = false;
    const activate = message('Open this event');
    activate.connect('activated', () => { opened = true; });
    source.addNotification(activate);
    await wait(400);
    await click(inbox.card.open);
    check(opened && !inbox.current, 'Click the message to activate the app');
    await wait(300);
    const ordinary = message('Routine alert');
    source.addNotification(ordinary);
    await wait(450);
    const interrupt = message('Priority alert', {urgency: MessageTray.Urgency.CRITICAL});
    source.addNotification(interrupt);
    await wait(650);
    check(!inbox.current && tray._banner?.notification === interrupt && tray._banner.visible,
        'Critical alert interrupts an open card');
    interrupt.destroy();
    ordinary.destroy();
    await wait(350);
    config.set_boolean('auto-expand', false);
    config.set_uint('preview-seconds', 5);
    pointer.notify_absolute_motion(now(), 1400, 800);
    await wait(100);
    const timed = message('Custom time');
    source.addNotification(timed);
    await wait(4500);
    check(ext._text.text === 'Calendar · Custom time', 'Long custom duration outlasts GNOME default');
    await wait(950);
    check(!tray.visible && !ext._preview.status, 'Custom duration expires');
    config.reset('preview-seconds');
    const reminder = message('Team review');
    let snoozed = false;
    reminder.addAction('Snooze', () => { snoozed = true; });
    reminder.addAction('View event', () => {});
    source.addNotification(reminder);
    await wait(450);
    check(ext._text.text === 'Calendar · Team review' && !tray._banner.visible,
        'Compact preview replaces the regular banner');
    config.set_uint('preview-style', 1);
    check(ext._text.text === 'Calendar', 'App-only preview');
    config.set_uint('preview-style', 2);
    check(ext._text.text === 'Notification', 'Generic preview');
    config.reset('preview-style');
    reminder.title = 'Design review';
    await wait(300);
    check(ext._text.text === 'Calendar · Design review', 'Live title update');
    await shot('notification');
    await click(ext._pill);
    check(inbox.current === reminder && !date.menu.isOpen,
        'Click expands the original notification');
    await shot('notification-expanded');
    await click(inbox.card.actions.get_first_child());
    check(snoozed && !ext._preview.status && ext._text.text === ext._clock.clock,
        'App action runs and the clock returns');

    const second = message('Upcoming meeting');
    source.addNotification(second);
    await wait(350);
    date.grab_key_focus();
    await key(Clutter.KEY_Return);
    check(inbox.current === second, 'Enter expands the preview');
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
    config.set_boolean('media', false);
    check(ext._text.text === ext._clock.clock, 'Disabled media keeps clock');
    config.reset('media');
    config.set_boolean('show-artist', true);
    check(ext._text.text.includes('Mira Vale'), 'Optional artist label');
    config.reset('show-artist');
    await wait(350);
    check(motion.kind === 'music' && motion._timer, 'Playback animates equalizer');
    await shot('music');
    ext._power.onBattery = true;
    config.set_boolean('clock-seconds', true);
    check(!ext._seconds && motion._interval === 50 && motion.kind === 'music',
        'Music covers the seconds clock and keeps playing at reduced frame rate');
    ext._power.onBattery = false;
    config.reset('clock-seconds');
    check(motion._interval === 33, 'Normal playback animation rate restored');
    player.playing = false;
    ext._render();
    check(!motion.kind && ext._icon.visible && !motion._timer, 'Pausing restores static pause icon');
    player.playing = true;
    ext._render();
    check(motion.kind === 'music', 'Resume restarts equalizer');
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
    check(inbox.current === playing && !menu.isOpen, 'Notification opens instead of player');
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
    check(ext._pill.width < 320 && ext._text.clutter_text.get_layout().is_ellipsized(),
        'Long title truncated');
    const textWidth = ext._text.width;
    ext._power.charging = true;
    ext._render();
    await wait(360);
    check(motion.trailing.visible && ext._text.width === textWidth &&
        ext._text.clutter_text.get_layout().is_ellipsized(),
        'Charging icon preserves the long title limit');
    ext._power = powerSource;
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
    check(!motion._timer, 'Disable clears the motion source');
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
