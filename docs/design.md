# Panelark design notes

**Reference environment** · Ubuntu 26.04.1 LTS · GNOME Shell 50.1 · Wayland

## Placement

The pill replaces the visible clock in the center of GNOME's existing date menu. The menu stays in the panel so the notification indicator, calendar and Super+V shortcut remain available. Disabling the extension restores the original clock. See [the user guide](guide.md) for controls, installation and testing.

## Behavior

| Event | Response |
| --- | --- |
| Nothing active | Show local time. Clicking opens the calendar. |
| Normal GNOME banner | Open a timed card below the pill, or expand on click in compact mode. Let the user review missed alerts from the pill. |
| Local print job | Animate while queued or printing. Briefly report completion, cancellation or failure according to CUPS. |
| Bluetooth device connects or disconnects | Show the status and device name for three seconds. Group simultaneous changes and preserve open media controls. |
| Output volume or display brightness changes | Show an icon, level meter and percentage for 1.5 seconds after the last change. Muting shows “Muted”. Restore the latest activity on expiry. |
| Playback starts | Show a small media icon and the track title. Ellipsize long titles. |
| Click or keyboard activation during playback | Expand to show title, artist and supported transport controls. Escape or clicking outside closes the card. |
| Playback pauses | Leave the player accessible so one click can resume it from the card. Return to the clock on stop or player exit if no other player is active. |
| AC connects or disconnects | Show power source and battery percentage for about 3 seconds, then restore the latest playback state. Only say “Charging” when the battery reports it. |
| Power changes during interaction | Keep the open card and its controls in place. Show power status inline until it expires. |
| Lock, overview or fullscreen on the primary display | Close the media card and suppress activity. The clock follows normal panel visibility. GNOME disables the extension on lock. |

Use short transitions around 180 ms. Respect reduced motion, make controls keyboard accessible, and pause effects when the pill is hidden. Keep GNOME's standard notifications intact.

## Battery use and stability · Panelark v9

Use the existing UPower service to detect battery operation, including when the extension starts unplugged. Keep elapsed time as the basis of animation speed. On battery, schedule music frames every 50 ms and other moving icons every 64 ms. Sample the reminder opacity on that same timer or every 100 ms when the icons are stationary. Restore the original 33 ms and 45 ms intervals and native reminder animation on AC or when the user opts out.

Check the active icon repaint count in equal time windows with idle rest temporarily disabled. Separately verify zero repaints during a rest without a reminder. These checks measure rendering work. Measuring battery runtime requires a controlled hardware test with matching brightness, applications and workload.

## Notifications and printing · Panelark v8

Show one card at a time, anchored under the primary panel. Leave focus with the active application until the user interacts. GNOME owns the queue, critical alerts, sounds and history. Use references to live notifications for stack navigation and reminders, discard withdrawn messages and clear all references on disable. Keep presentation mode, Do Not Disturb, per-app policies and reduced motion effective.

Listen for CUPS job signals as a cue to refresh a local snapshot for the current user. Run the optional Python helper asynchronously with a five-second timeout and keep filenames out of the requested attributes. Coalesce bursts and recheck active jobs every four seconds. Stop polling when idle. Only show success for an explicit completed state without a reported error.

## Motion · Panelark v7

Share the Cairo drawing functions between the top bar and GTK previews. Repaint only the small icon surfaces at a fixed size. Use a single animation timer and sleep between idle loops. The user can opt into continuous idle motion. Charging follows battery state independently of AC events. Keep the charging indicator alongside active playback and transfers. Stop timers on disable, when hidden and in presentation mode.

## Phase 4 · Panelark v6

Share a per-user GSettings schema between the Shell extension, native preferences and file shelf. Keep GTK imports out of Shell. Use a secondary click or Shift + Enter for quick actions and preserve calendar access. Pause activity titles during presentation mode. Read clipboard text only on explicit action.

Listen for LauncherEntry updates without owning the Unity bus name. Bound per-sender tracking and remove records when their sender exits. Optional local download monitoring observes partial file metadata. Present UPower estimates only when reported.

Launch a GTK shelf on demand. Accept local regular files, reference them in memory, and export file lists to compatible drop targets. Never overwrite a destination file. Send progress while copying and finish outstanding copies before closing.

## Phase 3 design

Observe GNOME Shell 50’s active message tray banner. Show a compact preview only when the primary pill is visible, the session is unlocked, the app permits banners and the player and calendar are closed. Keep critical, feedback and automatically expanded banners native. Leave timing, sound, actions, history and queue order with GNOME.

Hide the current banner contents while the preview is compact. Expand the same banner on request and let GNOME focus it. Close it on Escape or a second click. Release per-banner signal handlers on withdrawal or expiry, and restore any live banner when disabling Panelark. Check the private banner and focus APIs in `messageTray.js` on Shell upgrades.

## Phase 2 design

Read the connected devices from GNOME's Quick Settings Bluetooth client at startup. Compare devices by object path on device and adapter changes. Group signals arriving within 300 ms, ignore unchanged connections and use the last known name for removed devices. Update silently during sleep, resume, overview and fullscreen. Volume and brightness take priority, followed by notifications, Bluetooth, power, media and the clock.

Use GNOME Shell 50's per-monitor on-screen display call to route output volume and screen brightness into the visible primary island. Observe the output slider separately while Quick Settings is open. Leave other displays, unrelated events and hidden-panel feedback with GNOME. Restore the original handlers on disable. The extension does not write audio or brightness settings.

## Phase 1 design

1. **Integrate with the clock.** Use a GNOME 50 ES module extension with GJS, St, Clutter and scoped CSS. Insert the pill at the original clock label, keep the notification indicator and use a Shell popup for transport controls. Keep GNOME's existing clock and date menu intact underneath.
2. **Connect media.** Discover MPRIS players on the session bus, including ones already running. Follow owner and property changes asynchronously. Prefer the most recently started playing source, then the last paused source. Keep an open card bound to its player until dismissed or the player exits. Respect capability flags and handle missing metadata. Use a symbolic music icon as fallback and skip remote artwork downloads.
3. **Connect power.** Watch UPower on the system bus for `OnBattery` and display device state and percentage. Establish a baseline silently on enable and resume. Combine related changes, replace the previous expiry timer, and compute what to display from current state on expiry. If power data is unavailable, keep media working independently.
4. **Test and package.** Exercise the state logic with simulated players and power events. Test in a headless Wayland Shell before trying the actual desktop. Package a user-installable zip with enable, disable and uninstall instructions. Add preferences only for choices that matter after testing.

## Release checks

- Let two messages arrive during playback. Browse both, pause on hover, collapse with Escape, reopen the reminder and mark one reviewed. Check GNOME history and test a critical interruption.
- During a normal print run, verify the animation starts on submission, follows the local queue and returns to the prior activity. Check cancellation and failures using simulated jobs.

- Start at 1920 × 1080 and 100% scale. Also test larger text, fractional scaling, monitor changes, light and dark themes, and a crowded panel.
- Switch between two media players, close one mid-action, and rapidly unplug and reconnect power. Check that controls target the correct player and stale events never reappear.
- Check lock and unlock, suspend and resume, fullscreen video, overview, notification banners and the clock menu. Confirm no private titles on the lock screen.
- Repeatedly disable and re-enable. Verify no leftover actors, focus grabs, signal handlers, D-Bus watches, timers or errors. Disabling must restore the original panel without changing other extensions' settings.
- Keep the idle path event-driven. No periodic shell commands, GPU-specific services or polling for activity changes. Suspend frame updates during the idle rest. Compare idle CPU and wakeups with the extension enabled and disabled.

## Ideas for later releases

- Timers and system statistics remain candidates for later versions.

## Development notes

The clock integration uses GNOME Shell 50.1 internals in the installed dateMenu.js and panelMenu.js resources. Recheck the clock label and click gesture on Shell upgrades. The [GNOME 50 notes](https://gjs.guide/extensions/upgrading/gnome-shell-50.html) describe animation support.

Use the [MPRIS player specification](https://specifications.freedesktop.org/mpris/latest/Player_Interface.html) for transport capabilities and the [UPower device reference](https://upower.freedesktop.org/docs/Device.html) for battery properties. The local UPower interfaces are under `/usr/share/dbus-1/interfaces/`.
