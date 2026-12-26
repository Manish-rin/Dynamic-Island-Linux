#!/bin/bash
# Run from the project root after make pack. Use an isolated settings keyfile.
set -eu
umask 077
d=$(mktemp -d /tmp/island-startup-XXXXXX)
echo "Startup log in $d/log"
mkdir -p "$d"/{config,cache,data,runtime}
export HOME="$d" XDG_DATA_HOME="$d/data" XDG_CACHE_HOME="$d/cache"
export XDG_CONFIG_HOME="$d/config" XDG_RUNTIME_DIR="$d/runtime"
export GSETTINGS_BACKEND=keyfile LIBGL_ALWAYS_SOFTWARE=1 GIO_USE_VFS=local
unset WAYLAND_DISPLAY DISPLAY SESSION_MANAGER
dbus-run-session -- bash -eu <<'INNER' 2>"$d/daemon.log"
uuid=dynamic-island@manish-singh.local
# Clean checkouts can test reinstalls. Set PREVIOUS_BUNDLE to test upgrades.
gnome-extensions install "${PREVIOUS_BUNDLE:-dist/panelark.shell-extension.zip}"
schema="$XDG_DATA_HOME/gnome-shell/extensions/$uuid/schemas"
gsettings --schemadir "$schema" set org.gnome.shell.extensions.panelark card-width 440
gnome-extensions install --force "dist/panelark.shell-extension.zip"
test "$(gsettings --schemadir "$schema" get org.gnome.shell.extensions.panelark card-width)" = "uint32 440"
test -s "$XDG_DATA_HOME/gnome-shell/extensions/$uuid/schemas/gschemas.compiled"
gsettings set org.gnome.shell enabled-extensions "['$uuid']"
gsettings --schemadir "$XDG_DATA_HOME/gnome-shell/extensions/$uuid/schemas" set org.gnome.shell.extensions.panelark printing false
gnome-shell --wayland --headless --no-x11 --virtual-monitor 1920x1080 --mode=user > "$HOME/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 4
LC_ALL=C gnome-extensions info "$uuid" | tee "$HOME/info"
grep -q 'State: ACTIVE' "$HOME/info"
grep -q 'Name: Panelark' "$HOME/info"
version=$(python3 -c 'import json; print("{version-name} ({version})".format(**json.load(open("extension/metadata.json"))))')
grep -Fxq "  Version: $version" "$HOME/info"
gnome-extensions disable "$uuid"
sleep 0.5
! grep -E 'JS ERROR|CRITICAL' "$HOME/log"
INNER
