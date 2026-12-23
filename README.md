# Dynamic Island · Phase 2

A per-user extension for GNOME Shell 50 on Ubuntu Wayland. It replaces the visible top-bar clock with a centered pill and keeps the native calendar and notifications available.

![Media controls in the GNOME 50.1 test session](preview/active.png)

## Using the island

- **Bluetooth** shows “Connected” or “Disconnected” and the device name for three seconds. The island watches paired or trusted devices listed by GNOME Quick Settings. It groups simultaneous changes and ignores nearby scan results. Existing connections are silent at startup. A volume or brightness adjustment temporarily takes priority.
- **Volume** shows a blue meter and percentage when you use the volume keys or adjust the output slider in Quick Settings. Muting clears the bar and shows “Muted”. Amplified levels can exceed 100%.
- **Display brightness** shows an amber meter and percentage. Repeated adjustments refresh the same indicator. After 1.5 seconds the island returns to the latest media title, clock or unexpired power notice.
- **Normal GNOME feedback** remains available in fullscreen, in the overview, on secondary monitors and when the pill is hidden. Microphone and keyboard backlight indicators stay with GNOME.
- **Idle** shows the system time. Click to open the calendar and notifications.
- **Playback** shows the MPRIS track title. Click to open the media card. Local cover art is supported. Remote URLs use a music icon. Controls are enabled when the player supports them.
- **Paused** keeps the card available for resume. Stopping playback or closing the last player restores the time. An open card stays bound to its player if another starts playing.
- **Power changes** briefly show the power source and percentage, then return to the current activity. An open card remains usable.
- **Keyboard** users can press Enter or Space on the focused pill. Escape closes the card. The calendar icon and GNOME's default Super+V shortcut open the calendar during playback.

![Volume in GNOME Shell](preview/volume.png)
![Display brightness in GNOME Shell](preview/brightness.png)
![Bluetooth connection notice](preview/connected.png)
![Bluetooth disconnection with the player open](preview/disconnected.png)

## Updating an existing installation

Version 3 takes effect at your next login. Save your work, sign out of Ubuntu and sign in again. No script needs to run in the background. Check the loaded version with `gnome-extensions info dynamic-island@manish-singh.local`.

To roll back, run `gnome-extensions install --force dist/version-2.shell-extension.zip` from the project folder, then sign out and back in.

## Install or remove

The release lives in [dist](dist/). For a fresh installation on another GNOME 50 system, run this from the project folder.

```sh
gnome-extensions install dist/dynamic-island@manish-singh.local.shell-extension.zip
```

After signing out and back in, enable Dynamic Island in the Extensions app or run the following command.

```sh
gnome-extensions enable dynamic-island@manish-singh.local
```

To restore the original clock, disable Dynamic Island in Extensions or run the following command.

```sh
gnome-extensions disable dynamic-island@manish-singh.local
```

To remove the installed copy after disabling it, run `gnome-extensions uninstall dynamic-island@manish-singh.local`. The project files stay in this folder.

## Development

Run from the project root with GNOME Shell 50, GJS, gnome-extensions, dbus-run-session, make and unzip installed.

| Command | Coverage |
| --- | --- |
| `make test` | Bluetooth device changes, level conversion, icon filtering and private D-Bus tests with simulated MPRIS players and UPower devices |
| `make test-shell` | Temporary Wayland session with virtual input, simulated GNOME display events, fallback, timeout, player, power, screenshots and restoration checks |
| `make pack` | Build the extension ZIP and verify archive integrity |
| `bash tests/startup.sh` | Install the packed ZIP in a temporary profile and verify startup without test instrumentation |

The Shell tests use temporary home directories and session buses. They still share system services and require a working headless Mutter renderer. The test scripts print their log locations. No test scripts are shipped inside the ZIP.

## Compatibility

This release targets Shell 50. It uses the date menu's clock label and click gesture, the Quick Settings Bluetooth client, the output slider and the per-monitor display method, which can change across GNOME releases. Another extension moving or hiding the native date menu also moves or hides this pill. The headless checks use simulated Bluetooth devices and a 1920 × 1080 virtual monitor. The tests do not pair devices or change Bluetooth settings.
