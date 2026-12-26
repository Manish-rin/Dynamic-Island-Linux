# Panelark version history

Panelark uses [Semantic Versioning](https://semver.org/) starting with **v1.0.0**. The public version appears in Preferences and GitHub Releases. GNOME also tracks an integer build number for updates.

## v1.0.0 · First semantic release

[Download v1.0.0](https://github.com/Manish-rin/Dynamic-Island-Linux/releases/tag/v1.0.0)

- This release follows the legacy v9.0.0 build. The smaller public number marks the start of semantic versioning.
- Your settings and extension ID stay the same. Install over the existing version with `gnome-extensions install --force ./panelark.shell-extension.zip` and sign out and back in.
- Preferences now shows v1.0.0. GNOME Shell 50 reports `1.0.0 (10)`, where 10 is the internal build number.
- Future releases use patch numbers for compatible fixes, minor numbers for compatible features and major numbers for breaking changes.

## Legacy builds

The entries below use the original numbering. Their published tags and archived downloads retain their original names. All target GNOME Shell 50 and use `dynamic-island@manish-singh.local`.

### Build 9 · Battery use and stability

[Legacy v9.0.0 release](https://github.com/Manish-rin/Dynamic-Island-Linux/releases/tag/v9.0.0) · [Motion settings](guide.md#motion)

- Use a lower frame rate on battery for moving icons and share their timer with the reminder pulse. Plugging in restores the previous frame rate. The new option is under **Motion → Timing**.
- Run the extra seconds timer only when the clock is visible and GNOME is not already showing seconds.
- Skip duplicate player updates, ignore unused media properties and update album artwork only while the media card is open.
- Combine rapid transfer updates, track only the apps reporting progress and release their watches when they finish.
- Install from GitHub Releases with a SHA-256 checksum. The package includes the GPL-2.0-or-later notice and license.

### Build 8 · Notification cards and printing

[Version 8 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-8.shell-extension.zip) · [Notification controls](guide.md#expandable-notifications) · [Printing](guide.md#printing)

- Normal notifications open below the pill without taking keyboard focus. Choose the card size, line count, opening animation, icon and actions, or keep compact previews.
- Browse stacked messages with on-screen arrows and keyboard controls.
- Reopen missed alerts from a pulsing dot with an optional count. Mark a message reviewed to clear its reminder while keeping it in GNOME history.
- Set app colors and a fading outline, with built-in colors for WhatsApp, Telegram, Gmail and Discord.
- Pause the countdown on hover and allow more time for longer messages.
- Control fullscreen behavior and visible content. Critical alerts remain native and take priority over an open card.
- Follow local CUPS jobs from submission through completion. Choose separate animations for printing and success, control result duration and distinguish canceled, stopped or failed jobs. Document names stay private.

### Build 7 · Animated activity icons

[Version 7 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-7.shell-extension.zip) · [Motion previews](guide.md#motion)

- Choose from 15 animations for idle time, charging, playback, downloads and file transfers. Each activity has its own Off option.
- Preview choices in the Motion tab and adjust the speed, rest between idle loops and transition time.
- Keep the charging indicator visible alongside other activities until charging ends. Pause playback animations with the player.
- Respect GNOME reduced motion, hidden icons and presentation mode. Stop redrawing during idle rests.
- Update shelf copy progress on the GTK main loop to avoid a background-thread callback warning.

### Build 6 · Preferences, smart activities and quick actions

[Version 6 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-6.shell-extension.zip)

- Added native, searchable GTK 4 and libadwaita preferences with a live pill preview, persistent settings and a confirmed reset.
- Customize the clock, pill, animation, notification privacy, device feedback and media display.
- Right-click for presentation mode, clipboard tools, folders, calendar and the temporary drag-and-drop file shelf.
- Follow compatible download and transfer progress and view UPower estimates when available. The optional local Downloads watcher starts disabled.
- Added upgrade, preferences, file copy, clipboard, privacy and progress tests.

### Build 5 · Expandable desktop notifications

[Version 5 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-5.shell-extension.zip)

- Added compact app and title previews to the top bar. Click or press Enter to expand the original GNOME banner and use its actions.
- Preserved GNOME’s notification queue, history, Do Not Disturb settings and critical alerts.
- Added keyboard and pointer tests for expansion, dismissal, timeouts and interaction with media and volume changes.

### Build 4 · Panelark

[Version 4 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-4.shell-extension.zip)

- Renamed Dynamic Island to Panelark and added the lark logo. Existing installations can upgrade in place.
- Added a guide to setup, keyboard controls, device support, troubleshooting and rollback.
- Added a package check that compares the downloadable ZIP with the extension source.

### Build 3 · Bluetooth

[Version 3 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-3.shell-extension.zip)

- Added connected and disconnected notices for Bluetooth devices in Quick Settings.
- Grouped simultaneous changes, suppressed duplicate events and preserved active player controls.

### Build 2 · Volume and brightness

[Version 2 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/version-2.shell-extension.zip)

- Added meters for output volume and screen brightness, including mute and amplified volume.
- Kept GNOME's regular feedback on secondary displays and when the pill is hidden.

### Build 1 · Clock, playback and power

[Version 1 archive](https://raw.githubusercontent.com/Manish-rin/Dynamic-Island-Linux/3b61273763ef6d7533ab9358bd0ce15abd14cc54/dist/phase-1.shell-extension.zip)

- Replaced the visible clock with a compact top-bar display while retaining the calendar.
- Added playback controls for MPRIS players, local artwork and power-source notices.
