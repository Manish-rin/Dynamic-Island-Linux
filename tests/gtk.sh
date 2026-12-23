#!/bin/bash
# Real GTK widgets in a disposable Wayland session. Keep both buses and settings isolated.
set -euo pipefail
umask 077
if [[ ${1:-} != --inside ]]; then
    d=$(mktemp -d /tmp/panelark-gtk-XXXXXX)
    echo "GTK logs in $d"
    mkdir -p "$d"/{config,cache,data,runtime}
    export HOME="$d" XDG_DATA_HOME="$d/data" XDG_CACHE_HOME="$d/cache"
    export XDG_CONFIG_HOME="$d/config" XDG_RUNTIME_DIR="$d/runtime"
    export GSETTINGS_BACKEND=keyfile LIBGL_ALWAYS_SOFTWARE=1 GIO_USE_VFS=local
    unset WAYLAND_DISPLAY DISPLAY SESSION_MANAGER
    exec dbus-run-session -- bash "$0" --inside 2>"$d/daemon.log"
fi
[[ "$HOME" == /tmp/panelark-gtk-* && "$GSETTINGS_BACKEND" == keyfile ]] || exit 1
gnome-extensions install dist/panelark.shell-extension.zip
gnome-shell --wayland --headless --no-x11 --wayland-display=panelark-test --virtual-monitor 1440x960 --mode=user > "$HOME/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
export WAYLAND_DISPLAY=panelark-test GSK_RENDERER=cairo
for i in {1..50}; do
    [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]] && break
    sleep 0.2
done
export GI_TYPELIB_PATH=/usr/lib/gnome-shell/girepository-1.0 LD_LIBRARY_PATH=/usr/lib/gnome-shell
timeout 25 gjs -m tests/gtk.js 2>&1 | tee "$HOME/gtk.log"
grep -q 'GTK PASS' "$HOME/gtk.log"
! grep -Eq 'JS ERROR|CRITICAL|JS WARNING|Gtk-WARNING' "$HOME/gtk.log"
