# Panelark user guide

[Installation](../README.md#installation) · [Preferences](#preferences) · [Motion](#motion) · [Printing](#printing) · [Controls](#controls) · [Privacy](#privacy) · [Troubleshooting](#troubleshooting)

## Requirements

| Component | What you need |
| --- | --- |
| Desktop | GNOME Shell **50.x** with user extensions enabled. Other Shell versions and desktop environments such as KDE Plasma and Xfce are unsupported. |
| Installer | The `gnome-extensions` command. Ubuntu's `gnome-shell` package includes it. Run it as your normal desktop user. |
| Media controls | A player that exposes [MPRIS](https://specifications.freedesktop.org/mpris/latest/) on the session bus. Browser support depends on the browser and the page playing media. |
| Desktop notifications | GNOME notification banners enabled for the app. Available actions depend on the sender. |
| Printing (optional) | Local CUPS, its D-Bus job notifications and the system Python 3 bindings for CUPS. On Ubuntu the bindings are in `python3-cups`. Other features work without printing support. |
| Device indicators | GNOME Quick Settings for Bluetooth and output volume, GNOME display brightness support, and UPower for battery status. Each feature depends on the corresponding hardware and service. |

The ZIP includes the settings schema, preferences and file shelf. Preferences and the on-demand shelf use GTK 4 and libadwaita. The shelf also uses the `gjs` executable. These are available on the reference Ubuntu desktop. No extra service or account is required.

Check your session in a terminal on the desktop where you want to install Panelark.

```sh
gnome-shell --version
command -v gnome-extensions
```

The first command should show `GNOME Shell 50.x`. The second should print a path such as `/usr/bin/gnome-extensions`.

## Preferences

Right-click the center pill and choose **Panelark preferences**. You can also open Panelark from GNOME Extensions or run the following command.

```sh
gnome-extensions prefs dynamic-island@manish-singh.local
```

<p align="center">
  <img src="images/appearance.png" width="580" alt="Panelark’s native appearance settings with a live preview, color swatches and shape controls">
</p>

| Page | What you can change |
| --- | --- |
| General | Idle and middle-click actions, time format, optional seconds and date. Use **Restore defaults** to reset every page after confirmation. |
| Appearance | Midnight, Daylight or custom pill colors, accent, transparency, outline, corner radius, width limits, padding, text size and activity icons. GNOME sets the available panel height. |
| Motion | Live previews, one picker per activity, battery saving, animation speed, idle rest and pill transition time. |
| Activities | Media controls, artist, artwork, paused tracks, device indicators, update duration, battery estimates, transfer progress and print job updates. |
| Alerts | Automatic expansion, card size, animation, app icons, actions, stack navigation, timeouts, reminders and per-app colors. |
| Privacy | Presentation mode, fullscreen behavior, notification detail, message visibility and app exclusions. |
| Tools | File shelf capacity and which quick actions appear. |

Changes apply to the running extension and persist across logins. Reopen the quick menu to see changes to its items. Set pill transition time to zero to turn off motion in the pill.

## Motion

Open **Panelark preferences → Motion**. Each row has three animated styles and **Off**. Mix styles freely. The previews run without starting playback, plugging in a charger, transferring a file or printing.

![Panelark animation styles for the clock, charging, music, downloads, transfers and print jobs](images/motion.gif)

- **Idle clock** starts with Orbit. The clock stays clickable. The default five-second rest gives the animation a pause between passes. Set the rest to zero for a continuous loop.
- **Charging** runs while UPower reports an actively charging battery. It keeps moving alongside other activities and stops when charging ends, even if the cable stays connected. Battery Sweep is decorative. Check the power notice or quick menu for the actual percentage.
- **Music** moves only during playback. The equalizer and waveform are decorative and use no audio input. Pausing restores the pause icon.
- **Downloads and file transfers** have distinct effects alongside the existing progress meter. The meter and text show the progress supplied by the app.
- **Printing** and **Print completed** have separate animation pickers. See [Printing](#printing) for when they appear.

**Save power on battery** is on by default. While unplugged, the pill draws fewer frames and the reminder dot shares the icon timer. Your selected styles, animation speed, rest time and notification durations stay the same. Plugging in restores the usual frame rate. Turn this switch off under **Motion → Timing** if you prefer the same smoothness on battery. This option only affects Panelark.

Set animation speed between 50% and 180%. The pill pauses its effects in presentation mode, the overview and fullscreen. If previews are still, check GNOME’s animation setting, **Appearance → Show activity icons** and **Motion → Pill transition time**.

<details>
<summary>View the Motion controls</summary>

![Panelark Motion preferences](images/motion.png)

</details>

## Quick actions and file shelf

| Quick actions | File shelf |
| :---: | :---: |
| ![Quick actions opened from the center pill](images/actions.png) | ![Panelark file shelf with two sample documents](images/shelf.png) |

**Right-click** the pill, or focus it and press **Shift + Enter**. By default, middle-click opens the same menu. Open your home folder, Downloads when configured, the calendar, the shelf or preferences. Copy the current date and time, check the battery estimate or toggle presentation mode.

- **Clipboard tools** act on the current clipboard only when selected. Keep plain text, trim whitespace, join lines, change case or clear the clipboard. Transformations replace the contents with plain text. They skip empty or non-text data and text longer than one million characters.
- **File shelf** opens a separate native window. Drop local files into that window or click **+**. Drag a row into a compatible app, copy its path, or use **Copy all to…** to choose a local folder. Existing names are skipped. Directories, symbolic links and remote files are unsupported.
- The shelf holds up to 20 references by default. Removing a row or closing the window leaves the original files in place. The window stays open until a copy finishes. Copies use equal weight per file in the progress meter.

## Smart activities

<p align="center"><img src="images/download.png" width="480" alt="A simulated Firefox download at 42 percent"></p>

- **Download and transfer progress** appears when apps publish Unity LauncherEntry updates on the session bus. Panelark treats recognized browsers and download clients as downloads. Other reporters, including the file shelf, use the transfer setting. The latest visible activity gets the meter, with a count of additional reporters. Click it for quick actions.
- **Optional Downloads watcher** tracks new changes to local `.part` and `.crdownload` files. Enable it under Activities. It shows combined bytes when a percentage is unavailable and drops entries after a rename, removal or 45 seconds without changes. It cannot infer a total size or completion from inactivity.
- **Battery estimates** use the time to full or empty supplied by UPower. Check the quick menu or a power change notice. If the system has no estimate, Panelark shows the available battery information.

## Printing

| During a job | When CUPS reports completion |
| :---: | :---: |
| ![Animated printer beside Printing](images/printing.png) | ![Green check beside Print completed](images/printed.png) |

The animation starts when your application submits a job to the local CUPS queue. Opening a print dialog or saving a PDF alone does not create a job. The pill shows queued, held, printing or stopped status and a count for multiple active jobs. A result stays visible for five seconds by default. Canceled and failed jobs have distinct labels. Completion reflects what the queue reports. Some network printers accept a job before paper comes out.

- **Activities → Printing** controls monitoring, active jobs, results and result duration (1–30 seconds).
- **Motion → Printing** offers Paper feed, Print head, Pages or Off. **Print completed** offers Checkmark, Stamped page, Starlight or Off. Preview each style without using paper.
- Panelark asks local CUPS for your own job IDs, states, reasons and timestamps. It never requests document names or contents. The helper checks once on startup, responds to job events and rechecks every four seconds while jobs remain active. It sends no print commands.
- Direct web uploads, remote-only queues and services without local job events can be invisible. A short job may finish before an active state is observed. Jobs that disappear without a final state receive no success checkmark.

## Controls

![Idle clock](images/idle.png)

| When | What you can do |
| --- | --- |
| Clock is visible | Click to open the native calendar and notification list. |
| Notification arrives | Read the card automatically or click the pill to expand a compact preview. Click the pill again or press **Esc** to collapse. |
| A colored dot appears in the pill | Click the dot to review pending messages. Use the arrows to browse them. |
| A track is playing | Click the title for artwork, artist and playback controls. Unsupported buttons are dimmed. |
| Playback is paused | Click the title to resume from the card. Stop playback or close the last player to return to the clock. |
| Multiple players are open | Panelark favors the most recently active playing source, then a paused source. The open card stays with its player until dismissed or the source stops or exits. |
| You need the calendar during playback | Click the calendar icon in the card or use GNOME's default **Super + V** shortcut. |
| Using the keyboard | With the top-bar button focused, press **Enter** or **Space**. Use **Tab** to move between controls. Press **Esc** or click outside to close the card. |

## Expandable notifications

<details>
<summary>Compare the compact preview and the expanded card</summary>

![Compact notification](images/notification.png)
![Expanded notification](images/notification-expanded.png)

</details>

A normal notification opens a **380 px card** below the pill with the app, title, up to four lines of text and up to three actions supplied by the sender. It leaves keyboard focus in your current app. Expect eight seconds of reading time by default, with up to 15 extra seconds for longer messages. Hover to pause the countdown.

<p align="center">
  <img src="images/stack.png" width="480" alt="Calendar card showing Project review, event details, Snooze and View event actions, and navigation for two alerts"><br>
  <img src="images/reminder.png" width="480" alt="A colored dot and count inside the pill indicate one pending alert">
</p>

- **Read now.** Click a message to activate it, or choose an app action. Use the arrows on a stack to browse messages. Left and right arrow keys work when the card has focus.
- **Come back later.** Let a card time out or collapse it. Click the colored dot inside the pill to reopen pending messages, including during playback. The count tracks Panelark reminders for this session, independently of read status in the sending app. Temporary alerts and withdrawn notifications leave no reminder.
- **Clear a reminder.** Choose **Mark reviewed** to keep a message in GNOME history or **×** to dismiss it from history. **Super + V** opens the GNOME notification list.
- **Customize the card.** In **Alerts**, choose 300–600 px and 1–10 lines, Spring, Slide, Fade or None, plus stack, icon, action, timing, outline and reminder options. Enter app colors using displayed names, for example `Calendar=#52C8FF, Mail=#B796FF`. Disable **Open cards automatically** for a compact preview or disable **Expandable previews** for native banners.
- **Limit visible content.** Under **Privacy**, hide message text or select **App only** or **Generic label** to hide the title, body and actions. **Hide cards in fullscreen** closes a visible card on entering fullscreen. GNOME may defer new banners until you leave fullscreen.
- **Control interruptions.** Panelark follows Do Not Disturb and per-app banner permissions. Critical alerts, feedback and automatically expanded GNOME banners keep their native presentation. Apps listed in **Privacy → Exceptions** use native banners, which can still show message content.

<details>
<summary>View the Alerts controls</summary>

![Panelark Alerts preferences](images/alerts.png)

</details>

## Status indicators

![Power source notice](images/power.png)

| Output volume | Display brightness |
| :---: | :---: |
| ![Blue volume meter at 72 percent](images/volume.png) | ![Amber brightness meter at 48 percent](images/brightness.png) |
| **Mute** | **Bluetooth** |
| ![Muted output and empty meter](images/muted.png) | ![Studio Buds connected](images/connected.png) |

- **Volume and brightness** stay visible by default for 1.5 seconds after the last adjustment. Volume can exceed 100% when GNOME allows amplification. Microphone and keyboard backlight feedback stay with GNOME.
- **Bluetooth** shows the device name and connection state for three seconds by default. Panelark watches paired or trusted devices in Quick Settings. It groups simultaneous changes and skips devices already connected at login.
- **Power** shows the battery percentage when available and distinguishes charging, plugged in and running on battery. Plugging in a fully charged laptop shows “Plugged in”.
- **Overlapping updates** give priority to volume and brightness, followed by compact notifications, print jobs, Bluetooth and power. Printing can share the screen with an expanded notification. Progress normally appears ahead of media. You can reverse that order in Activities. The pill returns to the latest activity when a notice expires. An open player stays usable.

<p align="center">
  <img src="images/disconnected.png" width="480" alt="A Bluetooth disconnect notice above the open player">
</p>

By default Panelark hides temporary notices in fullscreen and the Activities overview. GNOME handles volume and brightness feedback when the pill is hidden and on secondary displays. The screenshots above come from a GNOME Shell 50.1 test session with simulated notifications, media and device events.

## Updates and rollback

To install a newer build, download the [latest extension ZIP](https://github.com/Manish-rin/Dynamic-Island-Linux/releases/latest/download/panelark.shell-extension.zip). From the folder containing it, run the following command.

```sh
gnome-extensions install --force ./panelark.shell-extension.zip
```

Sign out and back in, then check the loaded version with `gnome-extensions info dynamic-island@manish-singh.local`. The previous name or version can remain visible until you sign out.

### Version numbers and rollback

Panelark v1.0.0 follows the legacy v9.0.0 release. The extension ID and existing preferences are unchanged. Preferences shows the public release number. In `gnome-extensions info`, the number in parentheses is GNOME’s internal build, so `1.0.0 (10)` is newer than build 9.

To roll back, choose an installer from the [version history](changelog.md), then run the same `--force` command with the downloaded filename. Sign out and back in. Verify the version in Preferences.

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
| No printer animation appears | Check **Activities → Printing**, the Motion pickers and your local print queue. On Ubuntu, check `/usr/bin/python3 -I -c "import cups"`. If the module is missing, install it with `sudo apt install python3-cups`. |
| No progress appears | Enable downloads or transfers in Activities. Apps that publish no progress may be invisible. For local browser downloads, try the optional partial-file watcher. |
| The file shelf does not appear | Enable it under Tools and check that `command -v gjs` returns a path. Drop files into the open shelf window. |
| Preferences are missing | Reinstall the complete extension ZIP so GNOME compiles the settings schema. Sign out and in before testing. |
| The old version is still running | Start a new desktop login session. Switching an extension off and on does not reload changed JavaScript modules. |

For diagnostics, inspect the current boot's GNOME Shell log locally. Review any output before sharing it.

```sh
journalctl -b _COMM=gnome-shell --no-pager | grep -Ei 'panelark|dynamic-island'
```

## Privacy

Panelark runs inside GNOME Shell. It reads local media metadata, device names and system status, and sends playback commands to the selected player. It has no analytics, account system or remote artwork downloads. Panelark keeps references to up to 100 live notifications in memory for reminders. It writes no message history to disk. App names, notification titles and bodies, track titles and device names can appear in screen recordings and shared desktops. A title can include message text. Turn on **Presentation mode** before sharing your screen to keep the clock visible and hide incoming ordinary banners. Critical alerts, system feedback and other apps’ windows can still appear. GNOME retains its normal notification history. Close sensitive windows, including the file shelf, before sharing.

The extension stores preferences, including excluded app names, in GSettings. It keeps no clipboard history or saved shelf list. The optional Downloads watcher is off by default and uses file metadata. The shelf reads the files you choose for copying. Copies and clipboard edits persist after the window closes.
