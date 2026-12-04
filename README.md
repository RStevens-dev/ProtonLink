# ProtonLink

**A wrist-mounted controller for GPStar proton pack electronics.**

[![Simulator regression](https://github.com/RStevens-dev/ProtonLink/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/pages.yml) [![Native watch](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml) [![Mac simulator](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-desktop.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-desktop.yml)

ProtonLink brings pack status, audio, music and guarded equipment controls to the Waveshare ESP32-S3-Touch-AMOLED-2.06 watch. It works locally with a GPStar Wi-Fi Attenuator, without a cloud account. The browser starts in simulation. Live commands depend on Field Lock, fresh telemetry and equipment capability checks.

**Release status:** [2.0 Beta 1](https://github.com/RStevens-dev/ProtonLink/releases/tag/v2.0.0-beta.1)
is a public prerelease. The reconnect and track-title persistence fixes are in
development source, not in that download. See [release status](docs/RELEASE_STATUS.md)
for the tested build and remaining hardware checks.

[Try the browser demo](https://rstevens-dev.github.io/ProtonLink/) · [Download releases](https://github.com/RStevens-dev/ProtonLink/releases) · [Browse the documentation](docs/README.md)

## Choose your starting point

| I want to… | Start here |
| --- | --- |
| Explore without hardware | [Browser simulator](https://rstevens-dev.github.io/ProtonLink/) |
| Install or update a watch | [Getting started and hardware photos](docs/GETTING_STARTED.md) · [Firmware details](firmware/README.md) |
| Run the actual watch UI on Mac | [Native simulator](firmware/README.md#native-macos-simulator) |
| Connect a computer to my pack | [Local bridge](docs/LIVE_INTEGRATION.md) |
| Check equipment compatibility | [Compatibility](docs/COMPATIBILITY.md) |
| Fix a problem | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Install with a browser | [Web flasher preview](docs/BROWSER_FLASHER.md) |
| Retheme the watch visuals | [Editable theme kit](tools/visual-editor/README.md) |
| Develop or contribute | [Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) |

## What ProtonLink does

- Read-only pack and wand status, with unknown values kept unknown.
- Guarded pack start, stop and manual vent; three independent audio volume channels.
- Music transport, track selection, imported or synchronized names, favorites and local profiles.
- Optional controls gated by advertised GPStar routes, reported hardware and equipment state. Availability depends on the platform and firmware; see [compatibility](docs/COMPATIBILITY.md).

The reference rig uses GPStar I, a non-motion wand and an Attenuator reporting build `V6_20260714071426`, device protocol `60607` and audio version `111`. Other configurations require their own validation. See the [compatibility guide](docs/COMPATIBILITY.md) for limitations.

## Watch theme proof sheets

All eight presets share the same Pack layout and controls. These proof sheets
show the actual Pack-screen artwork, without simulated telemetry.

![Pack screen comparison: Original Beta 1, Ghostbusters ’95, Slimed Style, and Digital Field ’84](docs/images/theme-proof-sheet-01.webp)

![Pack screen comparison: Transit Dispatch, Cryogenic Response, Containment Forge, and Creator Template](docs/images/theme-proof-sheet-02.webp)

[Get the standalone creator template or all eight editable packs](tools/visual-editor/README.md#download-the-editable-kits).
Try the presets with **Watch artwork** in the browser simulator or **Artwork
preset** in the offline Visual Editor. These themes change the ProtonLink
display, not the GPStar pack.

## Build with us

Follow the [GPStar self-serve roadmap](https://github.com/RStevens-dev/ProtonLink/issues/36) or use the [rig report checklist](docs/ROADMAP.md#hardware-acceptance-checklist) to share what passed, what failed, and exactly what equipment you tested.

## Contributing and attribution

Contributions can be tested in simulation without physical equipment. See [CONTRIBUTING.md](CONTRIBUTING.md) for the test and reporting workflow.

ProtonLink is an independent project, not an official GPStar or Ghostbusters product. Upstream [GPStar firmware](https://github.com/GPStarTechnologies/GPStar-Core-Source) is GPL-3.0; ProtonLink does not vendor that firmware. The project's own license has not yet been selected. See the [Waveshare board guide](https://www.waveshare.com/wiki/ESP32-S3-Touch-AMOLED-2.06) and [branding provenance](docs/BRANDING.md).
