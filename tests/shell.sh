#!/bin/bash
# Run from the project root. Test instrumentation goes only into the temporary copy.
set -eu
umask 077
if [[ ${1:-} != --inside ]]; then
    d=$(mktemp -d /tmp/island-gnome-XXXXXX)
    echo "GNOME logs and screenshots in $d"
    mkdir -p "$d"/{config,cache,data/gnome-shell/extensions,runtime}
    export HOME="$d" XDG_DATA_HOME="$d/data" XDG_CACHE_HOME="$d/cache"
    export XDG_CONFIG_HOME="$d/config" XDG_RUNTIME_DIR="$d/runtime"
    export GSETTINGS_BACKEND=memory LIBGL_ALWAYS_SOFTWARE=1 GIO_USE_VFS=local
    unset WAYLAND_DISPLAY DISPLAY SESSION_MANAGER
    exec dbus-run-session -- bash "$0" --inside 2>"$d/daemon.log"
fi
[[ "$HOME" == /tmp/island-gnome-* && "$XDG_DATA_HOME" == "$HOME/data" && "$GSETTINGS_BACKEND" == memory ]] || exit 1
uuid=dynamic-island@manish-singh.local
ext="$XDG_DATA_HOME/gnome-shell/extensions/$uuid"
mkdir -p "$ext"
cp -r extension/. "$ext"
glib-compile-schemas --strict "$ext/schemas"
sed -i '/^            this._listen(Main.layoutManager, .monitors-changed/a\            if (!this.tested) { this.tested = true; smoke(this).catch(logError); }' "$ext/extension.js"
sed -i 's/bus = Gio.DBus.system/bus = null/' "$ext/printing.js"
cat tests/shell.js >> "$ext/extension.js"
gnome-shell --wayland --headless --no-x11 --virtual-monitor 1920x1080 --mode=user > "$HOME/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 2
gnome-extensions enable "$uuid"
for step in {1..290}; do
    grep -Eq 'ISLAND PASS|JS ERROR|CRITICAL' "$HOME/log" && break
    sleep 0.25
done
gnome-extensions disable "$uuid"
sleep 0.5
grep -A4 -E 'ISLAND|JS ERROR|JS WARNING|CRITICAL|dynamic-island|extension.js' "$HOME/log" || true
grep -q 'ISLAND PASS' "$HOME/log"
! grep -Eq 'JS ERROR|CRITICAL|ISLAND FAIL' "$HOME/log"
