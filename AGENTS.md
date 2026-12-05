# ProtonLink agent handoff

## What this repository is

ProtonLink is a local wrist controller for compatible GPStar proton pack props. Native watch target: **Waveshare ESP32-S3-Touch-AMOLED-2.06**, ESP32-S3, ESP-IDF 5.4 family and LVGL 9.5.0. Browser and Mac simulators are separate test surfaces. The watch image is not GPStar pack or wand firmware.

## Where to work

| Area | Files and entry points |
| --- | --- |
| Browser app | `index.html` → `simulator/index.html`; transport and command policy are in `simulator/live.js`, `simulator/commands.js`, and `simulator/reliability.js`. |
| Local bridge | `scripts/live_bridge.py`; test doubles and sanitized GPStar fixtures live in `tests/`. |
| Watch and Mac UI | `firmware/main/ui.c`, `ui_widgets.c`, `faces.c`; the Mac simulator shares the UI under `firmware/desktop/`. |
| Native state | `firmware/main/network.c`, `telemetry.c`, `control.c`, `connection.c`, `catalog.c`, and `usb_config.c`. |
| Themes | `tools/visual-editor/` contains masters and exporters. `simulator/theme-catalog.js` loads the browser presets; reviewed exports are in `simulator/approved-assets.js` and generated firmware artwork. |
| Flash and recovery | `flasher/` is real Web Serial; `scripts/build_installer_preview.py` generates a separate, simulation-only build using `flasher/preview/`. `scripts/verify_release.py` and `scripts/package_watch_preview.py` validate packaging. |

Read the [architecture](docs/ARCHITECTURE.md), [API notes](docs/API.md), or [development guide](docs/DEVELOPMENT.md) for details. Human setup docs start at [docs/README.md](docs/README.md).

## Keep these invariants

- Development goes to `dev`. `main` is the public release line. Don't create more standing branches, merge to `main`, tag, publish, or flash a physical device without the owner's explicit direction.
- Simulator startup is offline. Live control stays opt-in and requires Field Lock released, fresh status, the advertised capability, and an allowed pack state. Unknown status is not false or zero. In-flight actions are not replayed after a lost link. Local music profiles do not retarget a pack.
- Keep credential storage local. Never put passwords, network identifiers, or raw flash dumps in fixtures, logs, or downloads meant for sharing. Settings-only export excludes network credentials and arming state.
- An invalid image or checksum must stop installation. A valid layout that may affect saved settings is an advisory, not an invalid package. Consent applies before writing. Do not add mass erase or conflate test flash with a physical watch.
- Themes can change assets, not the 410 × 502 geometry, control IDs, touch bounds, holds, or behavior. Edit the master, export, and compare. Don't redraw project artwork when only a document changes.
- Do not change licensing by implication. Keep dependencies' notices and artwork credits. See [licensing and credits](docs/LICENSING.md).

## Validate before closing an issue

1. Run `npm test` and `python3 -m unittest discover -s tests`.
2. For browser work, run the Playwright specs in `tests/` using the [regression workflow](.github/workflows/pages.yml) as the command reference. Test the actual entry point. Include fixture-based regressions where behavior changed.
3. For watch work, follow the [native build](.github/workflows/native-watch.yml) and use its host C, artwork, and packaging checks. A successful desktop build does not replace the ESP32-S3 build.
4. Record exact commits and verification in the issue. Simulated results may close verified software work on `dev`. Track real boot, screen, USB, rollback, and GPStar rig evidence in [#35](https://github.com/RStevens-dev/ProtonLink/issues/35). Never label a simulator result as hardware verification.
