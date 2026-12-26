# Contributing to Panelark

You can help without writing code. Try a fresh install, check keyboard navigation, report a display issue at your preferred scale or improve an unclear instruction. Please use sample data when sharing screenshots.

## Your first pull request

1. [Check open issues](https://github.com/Manish-rin/Dynamic-Island-Linux/issues) or [suggest an improvement](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new/choose). Discuss larger changes before building them. Small fixes can go straight to a pull request.
2. Fork the project and clone your fork. Replace `YOUR-USERNAME` with your GitHub username.

   ```sh
   git clone https://github.com/YOUR-USERNAME/Dynamic-Island-Linux.git
   cd Dynamic-Island-Linux
   git switch -c fix/describe-the-change
   ```

3. Make one focused change. For documentation, check the rendered page and links. For code, run `make pack` and `make test`, then the relevant GNOME checks below. Please mention any checks you could not run.
4. Review `git status` and `git diff`, commit only the intended files and push your branch to your fork. Open a pull request against `main` with the problem, what changed and how you verified it.

By submitting a contribution you agree to license it under [GPL-2.0-or-later](LICENSE). Keep existing credits and identify the source and license of any third-party material.

## Build locally

Use Python 3.9 or newer, Make and `glib-compile-schemas` (Ubuntu package `libglib2.0-bin`). The source lives in `extension/`. Build from the repository root.

```sh
make pack
gnome-extensions install ./dist/panelark.shell-extension.zip
```

The install command is optional. Use a test profile for changes to Shell. Follow the [login and enable steps](README.md#installation) after installing. The generated ZIP belongs in your local `dist/` folder and on GitHub Releases.

## Reporting an issue

Check [troubleshooting](docs/guide.md#troubleshooting) first. For a reproducible problem, [open a bug report](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new/choose) with the smallest set of steps that triggers it. Include what you expected, what happened and whether the problem persists with other panel extensions disabled.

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
| [Design notes](docs/design.md) | Design decisions, behavior and manual checks |

## Running the checks

Use the project root as the working directory. The full suite needs GNOME Shell 50, GJS, Bash, Make, Python 3, D-Bus with `dbus-run-session` and a working headless Mutter renderer, GTK 4, libadwaita and the GNOME Shell preferences resources. The GTK test uses Ubuntu’s GNOME library paths.

| Command | What it checks |
| --- | --- |
| `make test` | Simulated Bluetooth, volume and brightness, mock MPRIS and UPower services, a fake CUPS queue and job events on a private bus |
| `make pack` | Builds the current ZIP and verifies its contents against the source |
| `make check-bundle` | Verifies the existing ZIP without rebuilding it |
| `make test-startup` | Checks a reinstall in a temporary profile and verifies that a custom setting survives. To test an upgrade, run `PREVIOUS_BUNDLE=/path/to/previous.zip make test-startup` |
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
- Rebuild with `make pack` after changing a file in `extension/`. Keep generated archives, local documents and personal settings out of commits.

## Versioning

Panelark follows [Semantic Versioning](https://semver.org/) from v1.0.0 onward. Compatibility covers the documented installation and upgrade path, saved settings and user-facing controls. Choose the highest applicable change.

| Change | Example starting from v1.0.0 |
| --- | --- |
| Compatible bug or security fix | v1.0.1 |
| New backward-compatible feature | v1.1.0 |
| Breaking change, such as removing a documented control or making existing settings incompatible | v2.0.0 |

In [metadata.json](extension/metadata.json), `version-name` holds the public version without the leading `v`. The integer `version` is the GNOME build number. Increment it for every published installer, including patch releases. Keep it increasing across major releases. GNOME’s [metadata rules](https://gjs.guide/extensions/overview/anatomy.html#version-name) limit the public name to 16 characters.

## Before sharing a build

1. Set both version fields, update the README and add a [changelog](docs/changelog.md) heading like `## v1.1.0 · Feature summary`. Its bullet points become the release notes.
2. Run the checks above. Test a fresh install and an upgrade from the previous ZIP in disposable profiles. Check [the manual release list](docs/design.md#release-checks) on real hardware.
3. Wait for GitHub checks to pass on the release commit. Push a tag matching `v` plus `version-name`, such as `v1.1.0`. Never reuse a published tag.
4. The release workflow validates the tag, builds and tests the ZIP and publishes it with `SHA256SUMS` as Latest. Download both assets into one folder and run `sha256sum --check SHA256SUMS`.
