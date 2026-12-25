import Gio from 'gi://Gio';

const MPRIS = 'org.mpris.MediaPlayer2';
const POWER = 'org.freedesktop.UPower';
const DBUS = 'org.freedesktop.DBus';
const PLAYER_FIELDS = ['PlaybackStatus', 'Metadata', 'CanControl', 'CanGoPrevious',
    'CanPlay', 'CanPause', 'CanGoNext'];
const FLAGS = Gio.DBusProxyFlags.DO_NOT_AUTO_START |
    Gio.DBusProxyFlags.GET_INVALIDATED_PROPERTIES;

// GNOME passes fractions of normal volume, including values above 1 for amplification.
export function levelStatus(name, level, maxLevel) {
    const brightness = name === 'display-brightness-symbolic';
    const volume = /^audio-volume-(muted|low|medium|high|overamplified)-symbolic$/.test(name);
    const muted = name === 'audio-volume-muted-symbolic';
    if (!brightness && !volume)
        return null;
    if (!muted && (!Number.isFinite(level) || level < 0))
        return null;

    const value = muted ? 0 : Math.min(level, brightness ? 1 : 2);
    const limit = Number.isFinite(maxLevel) ? maxLevel : 1;
    return {
        mode: brightness ? 'brightness' : 'volume',
        icon: name,
        text: muted ? 'Muted' : Math.round(value * 100) + '%',
        value,
        maximum: brightness ? 1 : Math.max(1, value, Math.min(limit, 2)),
    };
}

function read(proxy, name) {
    return proxy?.get_cached_property(name)?.recursiveUnpack();
}

function watch(bus, name, path, iface, cancel, ready) {
    Gio.DBusProxy.new(bus, FLAGS, null, name, path, iface, cancel, (_, result) => {
        let proxy;
        try {
            proxy = Gio.DBusProxy.new_finish(result);
        } catch (error) {
            if (!cancel.is_cancelled())
                console.warn(`Panelark: ${iface}: ${error.message}`);
            return;
        }
        if (!cancel.is_cancelled())
            ready(proxy);
    });
}

function clean(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function deviceName(device) {
    for (const field of [device.alias, device.name]) {
        const name = clean(field).replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
        if (name && !/^(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(name))
            return name;
    }
    return 'Bluetooth device';
}

export class BluetoothConnections {
    constructor(client) {
        this._client = client;
        this._connected = this._snapshot();
    }

    _snapshot() {
        const devices = new Map();
        // GNOME's Quick Settings client filters out unpaired, untrusted scan results.
        for (const device of this._client.getDevices()) {
            if (device.connected)
                devices.set(device.get_object_path(), deviceName(device));
        }
        return devices;
    }

    update() {
        const previous = this._connected;
        const current = this._snapshot();
        this._connected = current;
        const added = [...current.keys()].filter(path => !previous.has(path));
        const removed = [...previous.keys()].filter(path => !current.has(path));
        if (!added.length && !removed.length)
            return null;

        const connected = added.length > 0;
        const changes = connected ? added : removed;
        const names = connected ? current : previous;
        const label = connected ? 'Connected' : 'Disconnected';
        const detail = changes.length === 1 ? names.get(changes[0]) : changes.length + ' devices';
        return {
            mode: connected ? 'connected' : 'disconnected',
            icon: connected ? 'bluetooth-active-symbolic' : 'bluetooth-disconnected-symbolic',
            text: added.length && removed.length
                ? `${added.length} connected · ${removed.length} disconnected`
                : `${label} · ${detail}`,
        };
    }
}

export function trackInfo(metadata = {}) {
    const artists = metadata?.['xesam:artist'];
    const art = clean(metadata?.['mpris:artUrl']);
    return {
        title: clean(metadata?.['xesam:title']) || 'Now playing',
        artist: Array.isArray(artists) ? artists.map(clean).filter(Boolean).join(', ') : '',
        art: art.startsWith('file:///') ? art : null,
    };
}

export class Players {
    constructor(changed, bus = Gio.DBus.session) {
        this._bus = bus;
        this._changed = changed;
        this._entries = new Map();
        this._sequence = 0;
        this._cancel = new Gio.Cancellable();
        // Subscribe before enumeration so players starting during ListNames are included.
        this._subscription = bus.signal_subscribe(DBUS, DBUS, 'NameOwnerChanged',
            '/org/freedesktop/DBus', MPRIS, Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE,
            (_bus, _sender, _path, _iface, _signal, args) => {
                const [name, oldOwner, newOwner] = args.deepUnpack();
                if (oldOwner)
                    this._remove(name);
                if (newOwner)
                    this._add(name);
            });
        bus.call(DBUS, '/org/freedesktop/DBus', DBUS, 'ListNames', null, null,
            Gio.DBusCallFlags.NONE, 5000, this._cancel, (connection, result) => {
                try {
                    const [names] = connection.call_finish(result).deepUnpack();
                    if (!this._cancel.is_cancelled())
                        names.forEach(name => this._add(name));
                } catch (error) {
                    if (!this._cancel.is_cancelled())
                        console.warn(`Panelark: ${error.message}`);
                }
            });
    }

    _add(name) {
        if (!name.startsWith(MPRIS + '.') || this._entries.has(name))
            return;

        const entry = {name, cancel: new Gio.Cancellable()};
        this._entries.set(name, entry);
        watch(this._bus, name, '/org/mpris/MediaPlayer2', MPRIS + '.Player',
            entry.cancel, proxy => {
                if (!proxy.g_name_owner) {
                    this._remove(name);
                    return;
                }
                entry.proxy = proxy;
                entry.signal = proxy.connect('g-properties-changed', (_proxy, changed, invalidated) => {
                    // Position, volume and other frequent changes do not affect the pill.
                    if (PLAYER_FIELDS.some(key => changed.lookup_value(key, null) || invalidated.includes(key)))
                        this._update(entry);
                });
                this._update(entry);
            });
    }

    _update(entry) {
        const {proxy} = entry;
        const status = read(proxy, 'PlaybackStatus');
        const statusChanged = entry.status !== status;
        if (statusChanged)
            entry.order = ++this._sequence;
        entry.status = status;
        entry.playing = status === 'Playing';
        entry.active = entry.playing || status === 'Paused';
        const track = trackInfo(read(proxy, 'Metadata'));
        const control = read(proxy, 'CanControl') === true;
        const actions = {
            Previous: control && read(proxy, 'CanGoPrevious') === true,
            PlayPause: control && read(proxy, entry.playing ? 'CanPause' : 'CanPlay') === true,
            Next: control && read(proxy, 'CanGoNext') === true,
        };
        if (entry.track && !statusChanged &&
            track.title === entry.track.title && track.artist === entry.track.artist && track.art === entry.track.art &&
            Object.keys(actions).every(key => actions[key] === entry.actions[key]))
            return;
        entry.track = track;
        entry.actions = actions;
        this._changed();
    }

    _remove(name) {
        const entry = this._entries.get(name);
        if (!entry)
            return;
        entry.cancel.cancel();
        if (entry.proxy)
            entry.proxy.disconnect(entry.signal);
        this._entries.delete(name);
        entry.active = false;
        this._changed();
    }

    get current() {
        let best = null;
        for (const entry of this._entries.values()) {
            if (!entry.active)
                continue;
            if (!best || (entry.playing !== best.playing
                ? entry.playing : entry.order > best.order))
                best = entry;
        }
        return best;
    }

    control(entry, method) {
        if (!entry?.active || !entry.actions[method] || this._entries.get(entry.name) !== entry)
            return;
        entry.proxy.call(method, null, Gio.DBusCallFlags.NO_AUTO_START, 3000,
            entry.cancel, (proxy, result) => {
                try {
                    proxy.call_finish(result);
                } catch (error) {
                    if (!entry.cancel.is_cancelled())
                        console.warn(`Panelark: ${method}: ${error.message}`);
                }
            });
    }

    destroy() {
        this._cancel.cancel();
        this._bus.signal_unsubscribe(this._subscription);
        this._changed = () => {};
        for (const name of this._entries.keys())
            this._remove(name);
    }
}

export function powerStatus(onBattery, state, percentage, seconds = 0) {
    const source = onBattery ? 'On battery' : state === 1 ? 'Charging' : 'Plugged in';
    const percent = Number.isFinite(percentage) && percentage >= 0 && percentage <= 100
        ? ` · ${Math.round(percentage)}%` : '';
    const level = percent ? Math.round(percentage / 10) * 10 : null;
    const suffix = onBattery ? '' : state === 1 && level < 100 ? '-charging' : '-plugged-in';
    const icon = level === null ? 'battery-missing-symbolic' :
        `battery-level-${level}${suffix}-symbolic`;
    let estimate = '';
    if ((onBattery || state === 1) && Number.isFinite(seconds) && seconds > 0) {
        const minutes = Math.max(1, Math.round(seconds / 60));
        const time = minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm';
        estimate = time + (onBattery ? ' left' : ' to full');
    }
    return {onBattery, text: source + percent, icon, estimate};
}

export class Power {
    constructor(changed, bus = Gio.DBus.system, indicatorChanged = () => {}) {
        this._changed = changed;
        this._indicatorChanged = indicatorChanged;
        this._charging = false;
        this._cancel = new Gio.Cancellable();
        this._signals = [];
        const path = '/org/freedesktop/UPower';
        const attach = (key, proxy) => {
            this[key] = proxy;
            for (const signal of ['g-properties-changed', 'notify::g-name-owner'])
                this._signals.push([proxy, proxy.connect(signal, () => this._update())]);
            this._update();
        };
        watch(bus, POWER, path, POWER, this._cancel, proxy => attach('_root', proxy));
        watch(bus, POWER, path + '/devices/DisplayDevice', POWER + '.Device',
            this._cancel, proxy => attach('_device', proxy));
    }

    _update() {
        const current = read(this._root, 'OnBattery');
        const previous = this._onBattery;
        this._onBattery = current;
        if (typeof current === 'boolean' && typeof previous === 'boolean' && previous !== current)
            this._changed();
        // Charging can start or end without any change to the AC connection.
        const charging = current === false && !!this._device?.g_name_owner &&
            !!this._root?.g_name_owner && read(this._device, 'IsPresent') === true &&
            read(this._device, 'State') === 1;
        if (charging !== this._charging || current !== previous) {
            this._charging = charging;
            this._indicatorChanged();
        }
    }

    get onBattery() {
        return this._onBattery === true;
    }

    get charging() {
        return this._charging;
    }

    get status() {
        if (typeof this._onBattery !== 'boolean')
            return null;
        const device = read(this._device, 'IsPresent') ? this._device : null;
        return powerStatus(this._onBattery, read(device, 'State'), read(device, 'Percentage'),
            read(device, this._onBattery ? 'TimeToEmpty' : 'TimeToFull'));
    }

    destroy() {
        this._cancel.cancel();
        for (const [proxy, id] of this._signals)
            proxy.disconnect(id);
        this._signals = [];
    }
}
