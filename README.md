# ProtonLink

**A wrist-mounted controller for GPStar proton pack electronics.**

[![Simulator regression](https://github.com/RStevens-dev/ProtonLink/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/pages.yml) [![Native watch](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml) [![Mac simulator](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-desktop.yml/badge.svg?branch=main)](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-desktop.yml)

ProtonLink brings pack status, audio, music and guarded equipment controls to the Waveshare ESP32-S3-Touch-AMOLED-2.06 watch. It works locally with a GPStar Wi-Fi Attenuator, without a cloud account. Hardware capability checks and Field Lock govern command availability.

**Beta software:** automated builds and simulator tests are not a substitute for physical validation. The published Beta 1 has known rearming and track-cache issues; fixes are integrated in source for the next beta. See the release notes before flashing.

[Try the browser demo](https://rstevens-dev.github.io/ProtonLink/) · [Download releases](https://github.com/RStevens-dev/ProtonLink/releases) · [Get started](docs/GETTING_STARTED.md)

<img src="docs/images/industrial-control.jpg" width="345" alt="Browser Industrial Control with volume, music and guarded pack switches">

*Browser bench preview; the native watch and Mac share a separate LVGL interface.*

## Choose your starting point

| I want to… | Start here |
| --- | --- |
| Explore without hardware | [Browser simulator](https://rstevens-dev.github.io/ProtonLink/) |
| Install or update a watch | [Getting started](docs/GETTING_STARTED.md) · [Firmware details](firmware/README.md) |
| Run the actual watch UI on Mac | [Native simulator](firmware/README.md#native-macos-simulator) |
| Connect a computer to my pack | [Local bridge](docs/LIVE_INTEGRATION.md) |
| Check equipment compatibility | [Compatibility](docs/COMPATIBILITY.md) |
| Fix a problem | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Develop or contribute | [Contributing](CONTRIBUTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) |

## What ProtonLink supports

- Read-only pack and wand status, with unknown values kept unknown.
- Guarded pack start, stop and manual vent; three independent audio volume channels.
- Music transport, track selection, imported or synchronized names, favorites and local profiles.
- Optional controls gated by advertised GPStar routes, hardware generation and equipment state.

The reference rig uses GPStar I, a non-motion wand and an Attenuator reporting build `V6_20260714071426`, device protocol `60607` and audio version `111`. Other configurations require their own validation. See the [compatibility guide](docs/COMPATIBILITY.md) for limitations.

## Contributing and attribution

Contributions can be tested in simulation without physical equipment. See [CONTRIBUTING.md](CONTRIBUTING.md) for the test and reporting workflow.

ProtonLink is an independent project, not an official GPStar or Ghostbusters product. Upstream [GPStar firmware](https://github.com/GPStarTechnologies/GPStar-Core-Source) is GPL-3.0; ProtonLink does not vendor that firmware. The project's own license has not yet been selected. See the [Waveshare board guide](https://www.waveshare.com/wiki/ESP32-S3-Touch-AMOLED-2.06) and [branding provenance](docs/BRANDING.md).
