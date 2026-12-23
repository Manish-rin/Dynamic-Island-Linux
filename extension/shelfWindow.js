import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';
import {launcherInterface, shelfId} from './activities.js';

function control(label, icon, activate) {
    const button = new Gtk.Button({icon_name: icon, tooltip_text: label, valign: Gtk.Align.CENTER});
    button.connect('clicked', activate);
    return button;
}

export function dragContent(files) {
    const value = new GObject.Value();
    value.init(Gdk.FileList.$gtype);
    value.set_boxed(Gdk.FileList.new_from_array(files));
    return Gdk.ContentProvider.new_for_value(value);
}

function regularSize(file) {
    return new Promise(resolve => file.query_info_async('standard::type,standard::size',
        Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT, null, (source, result) => {
            try {
                const info = source.query_info_finish(result);
                resolve(info.get_file_type() === Gio.FileType.REGULAR ? info.get_size() : null);
            } catch {
                resolve(null);
            }
        }));
}

// Let GIO create the target exclusively. Do not overwrite existing files or
// follow symbolic links. All file I/O stays out of the Shell process.
async function copyOne(source, folder, progress) {
    const total = await regularSize(source);
    if (total === null)
        return false;
    const target = folder.get_child(source.get_basename());
    // Avoid invoking JS from a GIO worker. Sample only this active destination
    // from the GTK main loop and ignore any query that finishes after the copy.
    let pending = false;
    let timer = total && GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
        if (!pending) {
            pending = true;
            regularSize(target).then(done => {
                pending = false;
                if (timer && done !== null)
                    progress(Math.min(1, done / total));
            });
        }
        return GLib.SOURCE_CONTINUE;
    });
    try {
        return await new Promise(resolve => {
            source.copy_async(target, Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT,
                null, null, (file, result) => {
                    try {
                        resolve(file.copy_finish(result));
                    } catch {
                        resolve(false);
                    }
                });
        });
    } finally {
        if (timer)
            GLib.Source.remove(timer);
        timer = 0;
    }
}

export class ShelfWindow {
    constructor(app, settings) {
        this.settings = settings;
        this.files = new Map();
        this.window = new Adw.ApplicationWindow({application: app, title: 'Panelark File Shelf',
            default_width: 460, default_height: 480});
        const view = new Adw.ToolbarView();
        const header = new Adw.HeaderBar();
        this.addButton = control('Add files', 'list-add-symbolic', () => this._choose());
        this.clearButton = control('Remove all from shelf', 'edit-clear-all-symbolic', () => this.clear());
        header.pack_start(this.addButton);
        header.pack_end(this.clearButton);
        view.add_top_bar(header);
        const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 14,
            margin_start: 18, margin_end: 18, margin_bottom: 18, margin_top: 12});
        const hint = new Gtk.Label({label: 'Drop files here', css_classes: ['title-2']});
        content.append(hint);
        content.append(new Gtk.Label({label: 'Drag a row into another app, or copy all files to a folder.\nClosing this window clears the list.',
            wrap: true, justify: Gtk.Justification.CENTER, css_classes: ['dim-label']}));
        this.list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
        const scroll = new Gtk.ScrolledWindow({child: this.list, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER});
        content.append(scroll);
        this.status = new Gtk.Label({wrap: true});
        content.append(this.status);
        this.progress = new Gtk.ProgressBar({visible: false});
        content.append(this.progress);
        this.copyButton = new Gtk.Button({label: 'Copy all to…', css_classes: ['suggested-action', 'pill'],
            halign: Gtk.Align.CENTER});
        this.copyButton.connect('clicked', () => this._destination());
        content.append(this.copyButton);
        view.content = content;
        this.window.content = view;
        this.target = Gtk.DropTarget.new(Gdk.FileList.$gtype, Gdk.DragAction.COPY);
        this.target.connect('drop', (_target, list) => {
            if (this.busy)
                return false;
            this.add(list.get_files());
            return true;
        });
        view.add_controller(this.target);
        this.window.connect('close-request', () => {
            if (this.busy)
                return true;
            this.closed = true;
            this.clear();
            settings.disconnect(this._toggle);
            return false;
        });
        this._toggle = settings.connect('changed::file-shelf', () => {
            if (!settings.get_boolean('file-shelf'))
                this.window.close();
        });
        this._refresh();
    }

    _refresh(message = '') {
        this.copyButton.sensitive = this.clearButton.sensitive = !this.busy && this.files.size > 0;
        this.addButton.sensitive = this.list.sensitive = !this.busy;
        this.progress.visible = !!this.busy;
        this.status.label = message || (this.files.size === 1 ? '1 file' : this.files.size + ' files');
    }

    clear() {
        this.files.clear();
        this.list.remove_all();
        this._refresh();
    }

    _choose() {
        const dialog = new Gtk.FileDialog({title: 'Add to shelf'});
        dialog.open_multiple(this.window, null, (chooser, result) => {
            let files;
            try {
                files = chooser.open_multiple_finish(result);
            } catch {
                return;
            }
            this.add([...files]);
        });
    }

    async add(files) {
        const limit = this.settings.get_uint('shelf-limit');
        let added = 0;
        for (const file of files.slice(0, 256)) {
            if (this.files.size >= limit || this.closed || this.busy)
                break;
            const path = file.get_path();
            if (!path || this.files.has(path) || await regularSize(file) === null)
                continue;
            if (this.closed || this.busy || this.files.has(path) || this.files.size >= limit)
                continue;
            this.files.set(path, file);
            const row = new Adw.ActionRow({title: file.get_basename(), subtitle: file.get_parent().get_path(),
                use_markup: false, title_lines: 1, subtitle_lines: 1, tooltip_text: path});
            row.add_prefix(new Gtk.Image({icon_name: 'list-drag-handle-symbolic'}));
            row.add_suffix(control('Copy path', 'edit-copy-symbolic', () => {
                this.window.get_clipboard().set(path);
                this._refresh('Path copied');
            }));
            row.add_suffix(control('Remove from shelf', 'window-close-symbolic', () => {
                this.files.delete(path);
                this.list.remove(row);
                this._refresh();
            }));
            const drag = new Gtk.DragSource({actions: Gdk.DragAction.COPY});
            drag.connect('prepare', () => dragContent([file]));
            row.add_controller(drag);
            this.list.append(row);
            added++;
        }
        this._refresh(added === files.length ? '' :
            'Added ' + added + '. Skipped duplicates, unsupported files or items over the limit.');
    }

    _destination() {
        const dialog = new Gtk.FileDialog({title: 'Copy shelf files to folder'});
        dialog.select_folder(this.window, null, (chooser, result) => {
            let folder;
            try {
                folder = chooser.select_folder_finish(result);
            } catch {
                return;
            }
            this.copyTo(folder);
        });
    }

    _report(value, visible) {
        this.progress.fraction = Math.min(1, Math.max(0, value));
        const percent = Math.floor(value * 100);
        if (visible && this._percent === percent)
            return;
        this._percent = percent;
        Gio.DBus.session.emit_signal(null, '/io/github/manish_rin/PanelarkShelf',
            launcherInterface, 'Update', new GLib.Variant('(sa{sv})', ['application://' + shelfId + '.desktop', {
                'progress-visible': new GLib.Variant('b', visible),
                progress: new GLib.Variant('d', this.progress.fraction),
            }]));
    }

    async copyTo(folder) {
        if (this.busy || this.closed || !this.files.size)
            return;
        if (!folder.is_native())
            return this._refresh('Choose a local destination folder.');
        const files = [...this.files.values()];
        this.busy = true;
        let copied = 0;
        try {
            this._report(0, true);
            for (const [i, file] of files.entries()) {
                this._refresh('Copying ' + (i + 1) + ' of ' + files.length);
                if (await copyOne(file, folder, fraction =>
                    this._report((i + fraction) / files.length, true)))
                    copied++;
                this._report((i + 1) / files.length, true);
            }
        } finally {
            this.busy = false;
            this._report(1, false);
            this._refresh('Copied ' + copied + ' of ' + files.length +
                (copied < files.length ? '. Existing or unavailable files were skipped.' : ' files.'));
            if (!this.settings.get_boolean('file-shelf'))
                this.window.close();
        }
    }
}
