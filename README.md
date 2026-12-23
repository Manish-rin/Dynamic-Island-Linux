<p align="center">
  <img src="assets/panelark.png" width="144" alt="An orange lark perched on a rounded GNOME top bar">
</p>

<h1 align="center">Panelark</h1>
<p align="center"><strong>Your GNOME clock doubles as a media player and a place for quick updates.</strong></p>
<p align="center">
  <a href="dist/panelark.shell-extension.zip?raw=true"><strong>Download Panelark v5</strong></a> ·
  <a href="#installation">Install</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="preview/active.png" width="480" alt="Panelark showing Afterglow by Mira Vale with playback controls and a calendar button">
</p>

Panelark lives where the clock already sits in the GNOME top bar. Start a song and the time gives way to the track title. Click it to pause or skip. When a desktop notification arrives, click the preview to read it and use the app’s own buttons. Connect headphones, unplug the charger or change the brightness and the same space briefly shows what changed. When playback stops, the clock returns.

**GNOME Shell 50** · Tested on Ubuntu 26.04.1 LTS with GNOME Shell 50.1 and Wayland · Per-user installation

Previously called **Dynamic Island**. Already have it installed? [Upgrade in place](#updates-and-rollback).

## Requirements

| Component | What you need |
| --- | --- |
| Desktop | GNOME Shell **50.x** with user extensions enabled. Other Shell versions and desktop environments such as KDE Plasma and Xfce are unsupported. |
| Installer | The `gnome-extensions` command. Ubuntu's `gnome-shell` package includes it. Run it as your normal desktop user. |
| Media controls | A player that exposes [MPRIS](https://specifications.freedesktop.org/mpris/latest/) on the session bus. Browser support depends on the browser and the page playing media. |
| Desktop notifications | GNOME notification banners enabled for the app. Available actions depend on the sender. |
| Device indicators | GNOME Quick Settings for Bluetooth and output volume, GNOME display brightness support, and UPower for battery status. Each feature depends on the corresponding hardware and service. |

Only the desktop and installer are required to get started. The ZIP includes the extension code and styles. There is no separate app to launch, account to create or background service to install.

Check your session in a terminal on the desktop where you want to install Panelark.

```sh
gnome-shell --version
command -v gnome-extensions
```

The first command should show `GNOME Shell 50.x`. The second should print a path such as `/usr/bin/gnome-extensions`.

## Installation

### 1. Download the extension

[Download panelark.shell-extension.zip](dist/panelark.shell-extension.zip?raw=true) and leave it zipped. If GitHub opens a file page, choose **Download raw file**. GitHub's **Code → Download ZIP** contains the entire repository. If you downloaded that archive, extract it and use the smaller ZIP inside `dist/`.

### 2. Install for your account

Open a terminal in the folder containing `panelark.shell-extension.zip` and run the following command without `sudo`.

```sh
gnome-extensions install ./panelark.shell-extension.zip
```

### 3. Sign out and enable Panelark

Save your work, **sign out of the Ubuntu desktop and sign back in**. Locking and unlocking the screen keeps the same Shell session.

Open **Extensions**, switch on user extensions and enable **Panelark**. Alternatively, run these commands in the new session.

```sh
gnome-extensions enable dynamic-island@manish-singh.local
gnome-extensions info dynamic-island@manish-singh.local
```

Look for **Panelark**, version **5**, with state **ACTIVE**. A small rounded clock should appear in the center of the top bar. Click it to open the usual calendar, then try a volume key.

> The identifier `dynamic-island@manish-singh.local` stays the same across the rename so GNOME can update the existing extension. It is the extension ID, not a contact address.

<details>
<summary><strong>Build from a source checkout</strong></summary>

With Git, Make, Python 3 and the GNOME extension tools installed, run the following commands.

```sh
git clone https://github.com/Manish-rin/Dynamic-Island-Linux.git
cd Dynamic-Island-Linux
make pack
gnome-extensions install ./dist/panelark.shell-extension.zip
```

Continue with step 3 above. The build compares the archived files with the source in `extension/`. See [Development and testing](CONTRIBUTING.md) for the full test suite.

</details>

## Controls

| When | What you can do |
| --- | --- |
| Clock is visible | Click to open the native calendar and notification list. |
| A bell and notification title appear | Click the pill or press **Enter** when focused to expand the notification. Click the pill again or press **Esc** to close it. |
| A track is playing | Click the title for artwork, artist and playback controls. Unsupported buttons are dimmed. |
| Playback is paused | Click the title to resume from the card. Stop playback or close the last player to return to the clock. |
| Multiple players are open | Panelark favors the most recently active playing source, then a paused source. The open card stays with its player until dismissed or the source stops or exits. |
| You need the calendar during playback | Click the calendar icon in the card or use GNOME's default **Super + V** shortcut. |
| Using the keyboard | With the top-bar button focused, press **Enter** or **Space**. Use **Tab** to move between controls. Press **Esc** or click outside to close the card. |

## Expandable notifications

When GNOME would show a normal banner, Panelark shows the app and title in the top bar. The message body stays hidden until you expand the preview.

<p align="center">
  <img src="preview/notification.png" width="480" alt="Compact Calendar reminder for Design review with a bell and down arrow"><br>
  <img src="preview/notification-expanded.png" width="480" alt="Expanded reminder with the time, location and the calendar app’s Snooze and View event buttons">
</p>

- **Read or act.** Click the pill to reveal the original GNOME notification. Click the message to open it if the app supports that, or choose one of its buttons.
- **Read later.** Click the pill again, press **Esc** with the notification focused or let it time out. Use **Super + V** to find notifications GNOME keeps. The **×** button dismisses a notification from history. Temporary alerts disappear when they expire.
- **Control interruptions.** Panelark follows GNOME’s Do Not Disturb and per-app banner settings. Critical alerts and banners set to expand automatically keep their usual presentation. GNOME also handles new banners while the player or calendar is open.

## Status indicators

| Output volume | Display brightness |
| :---: | :---: |
| ![Blue volume meter at 72 percent](preview/volume.png) | ![Amber brightness meter at 48 percent](preview/brightness.png) |
| **Mute** | **Bluetooth** |
| ![Muted output and empty meter](preview/muted.png) | ![Studio Buds connected](preview/connected.png) |

- **Volume and brightness** stay visible for 1.5 seconds after the last adjustment. Volume can exceed 100% when GNOME allows amplification. Microphone and keyboard backlight feedback stay with GNOME.
- **Bluetooth** shows the device name and connection state for three seconds. Panelark watches paired or trusted devices in Quick Settings. It groups simultaneous changes and skips devices already connected at login.
- **Power** shows the battery percentage when available and distinguishes charging, plugged in and running on battery. Plugging in a fully charged laptop shows “Plugged in”.
- **Overlapping updates** give priority to volume and brightness, followed by notifications, Bluetooth and power. The pill returns to the latest activity when a notice expires. An open player stays usable.

<p align="center">
  <img src="preview/disconnected.png" width="480" alt="A Bluetooth disconnect notice above the open player">
</p>

In fullscreen or the Activities overview, Panelark suppresses its temporary notices. GNOME handles volume and brightness feedback when the pill is hidden and on secondary displays. The screenshots above come from a GNOME Shell 50.1 test session with simulated notifications, media and device events.

## Updates and rollback

To install a newer build, download the latest extension ZIP. From the folder containing it, run the following command.

```sh
gnome-extensions install --force ./panelark.shell-extension.zip
```

Sign out and back in, then check the loaded version with `gnome-extensions info dynamic-island@manish-singh.local`. The previous name or version can remain visible until you sign out.

To return to Panelark with standard GNOME banners, download [version 4](dist/version-4.shell-extension.zip?raw=true), run the command below from its folder and sign out and back in.

```sh
gnome-extensions install --force ./version-4.shell-extension.zip
```

## Disable or remove

To restore the original clock and GNOME indicators immediately, switch off Panelark in **Extensions** or run the following command.

```sh
gnome-extensions disable dynamic-island@manish-singh.local
```

To remove the installed copy after disabling it, run this command.

```sh
gnome-extensions uninstall dynamic-island@manish-singh.local
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| GNOME says the extension does not exist | Sign out and back in after installation. Confirm you installed the extension ZIP under the same user account. |
| The extension is incompatible or inactive | Run `gnome-shell --version` and `gnome-extensions info dynamic-island@manish-singh.local`. Check the main user extensions switch in **Extensions**. |
| The clock is missing or off-center | Panelark follows the existing date menu. Check extensions that move or hide the clock or replace the panel. Temporarily disable one at a time to identify a conflict. |
| Music plays but the clock stays visible | Check whether the player exposes MPRIS. Try another player or enable media session integration in your browser. |
| The music icon appears instead of album art | Panelark uses local artwork supplied by the player. It skips remote cover URLs. |
| A notification preview is missing | Check **Settings → Notifications** for Do Not Disturb and the app’s banner permissions. Leave fullscreen and the overview, close any open player or calendar, and try a normal notification. |
| A device notice is missing | Check that the device appears in GNOME Quick Settings or Power settings. Reconnect it outside fullscreen and the overview. |
| The old version is still running | Start a new desktop login session. Switching an extension off and on does not reload changed JavaScript modules. |

For diagnostics, inspect the current boot's GNOME Shell log locally. Review any output before sharing it.

```sh
journalctl -b _COMM=gnome-shell --no-pager | grep -Ei 'panelark|dynamic-island'
```

## Privacy

Panelark runs inside GNOME Shell. It reads local media metadata, device names and system status, and sends playback commands to the selected player. It has no analytics, account system or remote artwork downloads. Panelark uses GNOME’s active banner and keeps no separate notification history. App names, notification titles, track titles and device names can appear in screen recordings and shared desktops. A title can include message text. Review GNOME’s notification settings before sharing your screen.

## Support and contact

[Report a bug](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new/choose) with your distribution, GNOME Shell version, extension version and steps to reproduce it. Remove personal information from screenshots and logs. For a potential security issue, email the maintainer privately.

**Manish Singh** · [manishincode@gmail.com](mailto:manishincode@gmail.com) · [GitHub](https://github.com/Manish-rin)

[Development and testing](CONTRIBUTING.md) · [Version history](CHANGELOG.md) · [Design notes](PLAN.md)

## License

A license has not been selected. Contact Manish Singh about reuse or redistribution.
