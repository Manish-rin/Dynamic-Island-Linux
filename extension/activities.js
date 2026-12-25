import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const launcherInterface = 'com.canonical.Unity.LauncherEntry';
export const shelfId = 'io.github.manish_rin.PanelarkShelf';

export function progressKind(id) {
    return /firefox|chrom(e|ium)|brave|vivaldi|opera|epiphany|microsoft-edge|thunderbird|download|transmission|torrent|librewolf|floorp|zen_browser/i.test(id)
        ? 'downloads' : 'transfers';
}

// Respect partial Unity LauncherEntry updates. Only the reporting process can
// retire its own entries. Do not claim the Unity name from the desktop dock.
export class Activities {
    constructor(settings, changed, bus = Gio.DBus.session) {
        this._settings = settings;
        this._changed = changed;
        this._bus = bus;
        this._entries = new Map();
        this._partials = new Map();
        this._progress = bus.signal_subscribe(null, launcherInterface, 'Update', null, null,
            Gio.DBusSignalFlags.NONE, (_bus, sender, _path, _iface, _name, args) => {
                if (args.get_type_string() === '(sa{sv})')
                    this.update(sender, ...args.recursiveUnpack());
            });
        this._owners = new Map();
        this.configure();
    }

    // Watch just the reporting connections. A name watch also handles a sender
    // that disappeared between publishing the update and installing the watch.
    _watch(sender) {
        if (this._owners.has(sender))
            return;
        const watch = Gio.bus_watch_name_on_connection(this._bus, sender,
            Gio.BusNameWatcherFlags.NONE, null, () => {
                for (const [key, item] of this._entries) {
                    if (item.sender === sender)
                        this._entries.delete(key);
                }
                this._unwatch(sender);
                this._notify();
            });
        this._owners.set(sender, watch);
    }

    _unwatch(sender) {
        if (this._owners.has(sender)) {
            Gio.bus_unwatch_name(this._owners.get(sender));
            this._owners.delete(sender);
        }
    }

    _remove(key) {
        const item = this._entries.get(key);
        if (!item)
            return false;
        this._entries.delete(key);
        if (![...this._entries.values()].some(other => other.sender === item.sender))
            this._unwatch(item.sender);
        return true;
    }

    // Keep the first and last state immediate. Merge intermediate updates
    // faster than the meter can finish its 90 ms transition.
    _notify(intermediate = false) {
        const now = GLib.get_monotonic_time();
        const remaining = 90000 - (now - (this._lastUpdate ?? 0));
        if (intermediate && remaining > 0) {
            if (!this._pending)
                this._pending = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, Math.ceil(remaining / 1000), () => {
                    this._pending = 0;
                    this._notify();
                });
            return;
        }
        if (this._pending)
            GLib.Source.remove(this._pending);
        this._pending = 0;
        this._lastUpdate = now;
        this._changed();
    }

    update(sender, uri, properties) {
        const id = uri.replace(/^application:\/\//, '');
        if (!/^[a-z0-9_.-]{1,200}\.desktop$/i.test(id))
            return;
        const key = sender + '/' + id;
        const current = this._entries.get(key);
        const visible = properties['progress-visible'];
        const value = properties.progress;
        if (visible === undefined && value === undefined)
            return;
        if (visible === false || (Number.isFinite(value) && value < 0)) {
            if (this._remove(key))
                this._notify();
            return;
        }
        if (visible !== true && !Number.isFinite(value))
            return;
        const item = current ?? {sender, id, kind: progressKind(id), visible: false};
        const previous = item.value;
        const intermediate = item.visible && this._latest === key;
        item.visible ||= visible === true;
        if (Number.isFinite(value))
            item.value = Math.min(value, 1);
        if (intermediate && item.value === previous)
            return;
        this._latest = key;
        this._watch(sender);
        this._entries.delete(key);
        this._entries.set(key, item);
        if (this._entries.size > 64)
            this._remove(this._entries.keys().next().value);
        this._notify(intermediate && item.value !== 1);
    }

    get status() {
        const enabled = key => this._settings.get_boolean(key);
        if (enabled('presentation'))
            return null;
        const all = [...this._entries.values()].filter(item => item.visible && enabled(item.kind));
        const active = all.at(-1);
        if (active) {
            const download = active.kind === 'downloads';
            let name = download ? 'Download' : 'Transfer';
            if (enabled('show-progress-app')) {
                const short = active.id.slice(0, -8).split('.').at(-1).replace(/[-_]+/g, ' ');
                name = active.id === shelfId + '.desktop' ? 'File shelf' :
                    short.charAt(0).toUpperCase() + short.slice(1) || name;
            }
            const percent = Number.isFinite(active.value) ? ' · ' + Math.round(active.value * 100) + '%' : '';
            return {
                mode: 'progress', kind: download ? 'download' : 'transfer',
                text: name + percent + (all.length > 1 ? '  +' + (all.length - 1) : ''),
                value: active.value, maximum: 1,
                icon: download ? 'folder-download-symbolic' : 'edit-copy-symbolic',
            };
        }
        if (this._partials.size && enabled('downloads')) {
            const bytes = [...this._partials.values()].reduce((sum, item) => sum + item.size, 0);
            return {mode: 'progress', kind: 'download', text: 'Downloading · ' + GLib.format_size(bytes),
                icon: 'folder-download-symbolic'};
        }
        return null;
    }

    configure(folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD)) {
        this._stopMonitor();
        if (!folder || folder === GLib.get_home_dir() || !this._settings.get_boolean('downloads') ||
            !this._settings.get_boolean('watch-downloads') || this._settings.get_boolean('presentation'))
            return;
        try {
            this._monitor = Gio.File.new_for_path(folder).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
        } catch {
            return;
        }
        this._monitor.set_rate_limit(400);
        this._monitor.connect('changed', (_monitor, file, other, event) => {
            const type = Gio.FileMonitorEvent;
            if ([type.DELETED, type.MOVED_OUT, type.RENAMED].includes(event)) {
                this._forget(file.get_basename());
                if (event !== type.RENAMED || !other)
                    return;
                file = other;
            }
            this._track(file);
        });
    }

    _track(file) {
        const name = file.get_basename();
        if (!/\.(part|crdownload)$/i.test(name))
            return;
        if (this._partials.size >= 32 && !this._partials.has(name))
            this._forget(this._partials.keys().next().value);
        const item = this._partials.get(name) ?? {size: 0};
        this._partials.set(name, item);
        if (item.timeout)
            GLib.Source.remove(item.timeout);
        item.timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 45, () => {
            item.timeout = 0;
            this._forget(name);
            return GLib.SOURCE_REMOVE;
        });
        if (item.reading)
            return;
        item.reading = true;
        file.query_info_async('standard::size,standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS,
            GLib.PRIORITY_LOW, null, (f, result) => {
                if (this._partials.get(name) !== item)
                    return;
                item.reading = false;
                try {
                    const info = f.query_info_finish(result);
                    if (info.get_file_type() !== Gio.FileType.REGULAR)
                        return this._forget(name);
                    item.size = info.get_size();
                    this._changed();
                } catch {
                    this._forget(name);
                }
            });
    }

    _forget(name) {
        const item = this._partials.get(name);
        if (item?.timeout)
            GLib.Source.remove(item.timeout);
        if (this._partials.delete(name))
            this._changed();
    }

    _stopMonitor() {
        this._monitor?.cancel();
        this._monitor = null;
        for (const name of this._partials.keys())
            this._forget(name);
    }

    destroy() {
        this._changed = () => {};
        this._bus.signal_unsubscribe(this._progress);
        for (const sender of this._owners.keys())
            this._unwatch(sender);
        if (this._pending)
            GLib.Source.remove(this._pending);
        this._pending = 0;
        this._stopMonitor();
        this._entries.clear();
    }
}
