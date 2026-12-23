import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const now = () => Math.floor(GLib.get_real_time() / 1e6);
const stages = ['Print queued', 'Print held', 'Printing', 'Printer stopped',
    'Print canceled', 'Print failed', 'Print completed'];

// IPP job-state values 3–9. Only an explicit completion counts as success.
export class PrintJobs {
    constructor(path, settings, changed, bus = Gio.DBus.system,
        available = () => GLib.file_test('/run/cups/cups.sock', GLib.FileTest.EXISTS)) {
        this._path = path;
        this._settings = settings;
        this._changed = changed;
        this._jobs = new Map();
        this._bus = bus;
        this._available = available;
        this.configure();
    }

    configure() {
        this._stop();
        if (!this._settings.get_boolean('printing') || !this._bus || !this._available())
            return;
        this._since = now();
        this._signal = this._bus.signal_subscribe(null, 'org.cups.cupsd.Notifier', null,
            '/org/cups/cupsd/Notifier', null, Gio.DBusSignalFlags.NONE,
            (_bus, _sender, _path, _iface, event) => {
                // The signal can refer to another user's job. Ignore its payload.
                if (event.startsWith('Job'))
                    this._request(100);
            });
        this._request(1);
    }

    _request(delay) {
        if (this._process) {
            this._again = true;
            return;
        }
        if (this._poll && this._delay <= delay)
            return;
        if (this._poll)
            GLib.Source.remove(this._poll);
        this._delay = delay;
        this._poll = GLib.timeout_add_once(GLib.PRIORITY_LOW, delay, () => {
            this._poll = 0;
            this._read();
        });
    }

    async _read() {
        let proc;
        const since = now();
        try {
            proc = Gio.Subprocess.new(['/usr/bin/python3', '-I', this._path + '/print-status.py',
                String(this._since)], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            this._process = proc;
            this._deadline = GLib.timeout_add_once(GLib.PRIORITY_LOW, 5000, () => {
                this._deadline = 0;
                proc.force_exit();
            });
            const output = await new Promise((resolve, reject) => {
                proc.communicate_utf8_async(null, null, (child, result) => {
                    try {
                        resolve(child.communicate_utf8_finish(result)[1]);
                    } catch (error) {
                        reject(error);
                    }
                });
            });
            if (proc !== this._process)
                return;
            if (!proc.get_successful())
                throw new Error('Printing service unavailable');
            this.update(JSON.parse(output));
            this._since = since;
        } catch {
            if (proc === this._process) {
                this._jobs.clear();
                this._changed();
            }
        } finally {
            if (proc && proc === this._process) {
                this._process = null;
                if (this._deadline)
                    GLib.Source.remove(this._deadline);
                this._deadline = 0;
                if (this._again || this._active())
                    this._request(this._again ? 100 : 4000);
                this._again = false;
            }
        }
    }

    update(rows) {
        const previous = this._jobs;
        this._jobs = new Map();
        for (const [id, state, created] of rows) {
            if (!Number.isInteger(state) || state < 3 || state > 9)
                continue;
            const key = id + '/' + created;
            this._jobs.set(key, state);
            if (state >= 7 && state !== previous.get(key) && this._settings.get_boolean('print-result'))
                this._showResult(state);
        }
        this._changed();
    }

    _showResult(state) {
        if (this._timeout)
            GLib.Source.remove(this._timeout);
        this._result = state;
        this._timeout = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT,
            this._settings.get_uint('print-seconds') * 1000, () => {
                this._result = this._timeout = 0;
                this._changed();
            });
    }

    _active() {
        return [...this._jobs.values()].filter(s => s < 7).length;
    }

    get status() {
        const active = [...this._jobs.values()].filter(s => s < 7);
        const result = this._settings.get_boolean('print-result') && this._result;
        const state = result || (active.includes(5) ? 5 : active[0]);
        if (!this._settings.get_boolean('printing') || !state ||
            (!result && !this._settings.get_boolean('print-active')))
            return null;
        const count = !result && active.length > 1 ? ' · ' + active.length : '';
        return {
            mode: 'printing', text: stages[state - 3] + count,
            icon: state === 9 ? 'emblem-ok-symbolic' : state >= 6 ? 'dialog-warning-symbolic' : 'printer-symbolic',
            kind: state === 9 ? 'printed' : [3, 5].includes(state) ? 'printing' : null,
        };
    }

    _stop() {
        if (this._signal)
            this._bus.signal_unsubscribe(this._signal);
        for (const id of [this._poll, this._timeout, this._deadline])
            if (id)
                GLib.Source.remove(id);
        this._signal = this._poll = this._timeout = this._deadline = this._result = 0;
        this._again = false;
        this._process?.force_exit();
        this._process = null;
        this._jobs.clear();
    }

    destroy() {
        this._stop();
        this._changed = () => {};
    }
}
