# Working on Panelark

## Reporting an issue

Check [troubleshooting](README.md#troubleshooting) first. For a reproducible problem, [open a bug report](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new/choose) with the smallest set of steps that triggers it. Include what you expected, what happened and whether the problem persists with other panel extensions disabled.

These commands identify the environment and installed build.

```sh
gnome-shell --version
echo "$XDG_SESSION_TYPE"
gnome-extensions info dynamic-island@manish-singh.local
```

Redact your username, personal paths, notification content, track titles, device names and hardware addresses. For a suspected security issue, contact [Manish Singh](mailto:manishincode@gmail.com) privately.

## Source map

| File | Responsibility |
| --- | --- |
| [extension/metadata.json](extension/metadata.json) | Identity, version and supported Shell releases |
| [extension/extension.js](extension/extension.js) | Date menu integration, media card, on-screen indicators, timeouts and cleanup |
| [extension/sources.js](extension/sources.js) | MPRIS and UPower listeners, Bluetooth device changes and level conversion |
| [extension/motion.js](extension/motion.js) and [effects.js](extension/effects.js) | Icon selection, scheduling and shared Cairo drawings for Shell and Preferences |
| [extension/notifications.js](extension/notifications.js) | GNOME banner eligibility, expansion, focus and cleanup |
| [extension/card.js](extension/card.js) and [inbox.js](extension/inbox.js) | Notification presentation, reading time, pending reminders and stack navigation |
| [extension/printing.js](extension/printing.js) and [print-status.py](extension/print-status.py) | CUPS job events, current-user snapshots, result tracking and timeout handling |
| [extension/prefs.js](extension/prefs.js), [schemas](extension/schemas) and [config.js](extension/config.js) | Native preferences, persistence, clock and appearance |
| [extension/activities.js](extension/activities.js) | Progress signals and optional Downloads monitoring |
| [extension/actions.js](extension/actions.js) | Shell quick actions and clipboard tools |
| [extension/shelf.js](extension/shelf.js) and [shelfWindow.js](extension/shelfWindow.js) | On-demand GTK file shelf and asynchronous copies |
| [extension/stylesheet.css](extension/stylesheet.css) | Styles scoped to the pill, media card and expanded notification |
| [PLAN.md](PLAN.md) | Design decisions, behavior and manual checks |

## Running the checks

Use the project root as the working directory. The full suite needs GNOME Shell 50, GJS, Bash, Make, Python 3, D-Bus with `dbus-run-session` and a working headless Mutter renderer, GTK 4, libadwaita and the GNOME Shell preferences resources. The GTK test uses Ubuntu’s GNOME library paths.

| Command | What it checks |
| --- | --- |
| `make test` | Simulated Bluetooth, volume and brightness, mock MPRIS and UPower services, a fake CUPS queue and job events on a private bus |
| `make pack` | Builds the current ZIP and verifies its contents against the source |
| `make check-bundle` | Verifies the existing ZIP without rebuilding it |
| `make test-startup` | Upgrades v8 in a temporary profile and checks that a custom setting survives and Panelark loads as active |
| `make test-gtk` | Opens the packaged preferences in an isolated session and exercises settings, drag data, sample file copies, progress and shelf launch |
| `make test-shell` | Tests simulated notifications, virtual keyboard and pointer interactions, takes screenshots and verifies cleanup in a separate headless Wayland session |

Render the animation comparison with `gjs -m tests/motion-preview.js /path/to/empty-directory`. Encode the resulting numbered PNG frames at 25 fps.

The Shell tests print a temporary directory containing their logs and screenshots. They share system services with the host. Use a development environment for changes you do not trust. The test code stays outside the distributed ZIP.

GitHub Actions runs the package check and the device tests. Run all three GNOME session tests locally for changes to the top bar, menu, event handling or extension lifecycle.

## Preparing changes

- Keep the extension ID stable so GNOME recognizes updates. Change the display name in metadata when needed.
- Connect listeners when enabling the extension. Cancel timers, disconnect handlers and restore Shell behavior when disabling it.
- Test rapid changes and check that temporary feedback returns to the latest state. Avoid logging track titles or device identifiers.
- For behavior changes, include a regression test. For visual changes, include a screenshot with sample data and the Shell version and display scale.
- Rebuild with `make pack` after changing a file in `extension/`. The repository ships a ready-to-install bundle, so the ZIP and sources must agree.

## Before sharing a build

1. Update the version in metadata, the README and the [changelog](CHANGELOG.md). Keep the previous working archive available for rollback.
2. Run all checks above. Test a fresh install, an in-place update and removal from a disposable profile.
3. Verify the original clock, calendar and system indicators return after disabling the extension. Check the [manual release list](PLAN.md#release-checks) on real hardware.
4. Review the distribution terms with the maintainer. A project license is still undecided.
