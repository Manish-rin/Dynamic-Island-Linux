<p align="center">
  <img src="docs/images/panelark.png" width="112" alt="Panelark's orange bird perched on the top bar">
</p>

<h1 align="center">Panelark</h1>
<p align="center">Your GNOME clock shows what’s playing, what just arrived and what’s still in progress.</p>
<p align="center">
  <a href="https://github.com/Manish-rin/Dynamic-Island-Linux/releases/download/v1.0.0/panelark.shell-extension.zip"><strong>Download Panelark v1.0.0</strong></a> ·
  <a href="#installation">Install</a> ·
  <a href="docs/guide.md">User guide</a> ·
  <a href="docs/changelog.md">Changelog</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <img src="docs/images/active.png" width="440" alt="Music controls in the center of the GNOME top bar">
  <img src="docs/images/stack.png" width="440" alt="A stack of calendar reminders with Snooze and View event buttons">
</p>

Panelark replaces the clock in the center of the GNOME top bar. When nothing needs your attention, it shows the time. Click the clock for your calendar or right-click the pill for preferences and quick actions.

| When you… | Panelark… |
| --- | --- |
| Get a message | Opens a readable card and leaves a reminder you can revisit. |
| Play music | Shows the track and offers playback controls on click. |
| Print, download or copy files | Shows activity from supported apps and local CUPS queues. |
| Change volume, brightness, Bluetooth or power | Briefly shows the change, then returns to the previous activity. |
| Unplug your laptop | Reduces animation redraws while keeping your chosen styles and timing. |

## Installation

**Requires GNOME Shell 50.x** with user extensions enabled. Tested on Ubuntu 26.04.1 LTS, GNOME 50.1 and Wayland. Check your version with `gnome-shell --version`.

1. Download [panelark.shell-extension.zip](https://github.com/Manish-rin/Dynamic-Island-Linux/releases/download/v1.0.0/panelark.shell-extension.zip) from the [v1.0.0 release](https://github.com/Manish-rin/Dynamic-Island-Linux/releases/tag/v1.0.0). Leave it zipped. The **Source code** archives are for development.
2. Open a terminal in the download folder and install it for your user account.

   ```sh
   gnome-extensions install ./panelark.shell-extension.zip
   ```

3. Save your work, **sign out and sign back in**. Enable **Panelark** in the Extensions app or run the following commands.

   ```sh
   gnome-extensions enable dynamic-island@manish-singh.local
   gnome-extensions info dynamic-island@manish-singh.local
   ```

**Updating?** v1.0.0 starts our [semantic versioning](docs/changelog.md) series and succeeds the earlier numbered builds. Use `gnome-extensions install --force ./panelark.shell-extension.zip` in step 2. The original extension ID keeps settings across upgrades from Dynamic Island. See [updates and rollback](docs/guide.md#updates-and-rollback).

## Make it yours

Right-click the pill and select **Panelark preferences**. Try **Alerts** to adjust message size and reading time, **Motion** to preview animations or **Privacy** to hide message content while sharing your screen.

[Controls](docs/guide.md#controls) · [Notifications](docs/guide.md#expandable-notifications) · [Printing](docs/guide.md#printing) · [File shelf](docs/guide.md#quick-actions-and-file-shelf) · [Troubleshooting](docs/guide.md#troubleshooting) · [Uninstall](docs/guide.md#disable-or-remove)

## Help improve Panelark

A report from a different laptop or display can catch something we missed. Try the [installation steps](#installation), check a long title at your usual text size, or test a print notification on your next print run. Share what you expected and what happened, with private details removed.

[Report a bug](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new?template=bug_report.yml) · [Suggest a feature](https://github.com/Manish-rin/Dynamic-Island-Linux/issues/new?template=feature_request.yml) · [Build and submit a change](CONTRIBUTING.md)

Maintained by [Manish Singh](https://github.com/Manish-rin) · [manishincode@gmail.com](mailto:manishincode@gmail.com) · [Report a security issue privately](.github/SECURITY.md)

## License

Copyright © 2026 Manish Singh and Panelark contributors. Panelark is licensed under the [GNU General Public License, version 2 or later](LICENSE) (`GPL-2.0-or-later`). You can use, study, modify and share it. If you distribute a modified version, keep the license and notices, identify your changes and provide the corresponding source under the GPL.
