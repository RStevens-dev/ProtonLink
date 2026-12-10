# ProtonLink

> [!IMPORTANT]
> **Heavily AI-driven development.** ProtonLink’s code and artwork to date were generated with AI. Automated tests passed, and operation has been checked on specific equipment. That does not guarantee it will work on your setup. ProtonLink is provided as is, without warranty. You use it at your own risk; to the extent permitted by law, the project maintainers assume no liability for losses arising from its use.

ProtonLink puts the status, audio controls, and music of a compatible GPStar proton pack prop on your wrist. It runs locally on the **Waveshare ESP32-S3-Touch-AMOLED-2.06** watch. It does not replace the firmware in your GPStar pack or wand.

[Try the browser demo](https://rstevens-dev.github.io/ProtonLink/) · [Download a release](https://github.com/RStevens-dev/ProtonLink/releases) · [Read the guides](docs/README.md)

**Start with the simulator.** No equipment or account is needed for the public demo. The watch starts locked. On compatible gear, live controls require Field Lock to be off, fresh pack status, and support for the requested action.

**What can I download today?** See [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases) for the newest published beta. Code on `dev` can be newer than the latest download. See [release status](docs/RELEASE_STATUS.md) for what’s been tested.

## Choose your starting point

| I want to… | Start here |
| --- | --- |
| See what it does | [Browser simulator](https://rstevens-dev.github.io/ProtonLink/) |
| Check my GPStar gear | [Compatibility](docs/COMPATIBILITY.md) |
| Install and connect a watch | [Getting started](docs/GETTING_STARTED.md) |
| Try the watch interface on my Mac | [Native simulator](firmware/README.md#native-macos-simulator) |
| Use my computer with a pack | [Local bridge](docs/LIVE_INTEGRATION.md) |
| Learn about installation and recovery | [Browser flasher](docs/BROWSER_FLASHER.md) |
| Fix a problem | [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Make the watch look different | [Editable themes](tools/visual-editor/README.md) |

## What ProtonLink does

- Shows pack and wand status. If a reading is unknown, the display says so.
- On supported rigs, lets you start or stop the pack, request a manual vent, and adjust three audio levels.
- Lets you select music, save favorites, and organize track names in local libraries.
- Shows only the controls your setup supports. The [compatibility guide](docs/COMPATIBILITY.md) says which setups have been tested.

## Watch theme proof sheets

The four built-in looks use the same Pack screen layout and controls. This sheet shows them without live readings.

![Pack screen comparison: Original Beta 1, Ghostbusters ’95, Slimed Style, and Digital Field ’84](docs/images/theme-proof-sheet-01.webp)

[Get the blank template or the bundle of editable packs](tools/visual-editor/README.md#download-the-editable-kits). Choose **Watch artwork** in the browser simulator or **Artwork preset** in the offline editor. A theme changes the watch display, not the equipment.

On builds that include button profiles, [customize button images and actions](tools/visual-editor/README.md#customize-one-button), then export them from the editor and try them on the virtual pack. Simulator imports do not change live controls or watch firmware. A [custom watch build](tools/visual-editor/README.md#build-a-native-button-profile) can opt in to remapping the fixed Pack, Music, Stream, and Audio button slots.

## Build with us

See [how to contribute](CONTRIBUTING.md), the [roadmap](docs/ROADMAP.md), or the [physical test checklist](docs/ROADMAP.md#hardware-acceptance-checklist). [AGENTS.md](AGENTS.md) is the technical handoff for coding agents.

## Contributing and attribution

ProtonLink is an independent fan project. It does not include the [GPStar firmware](https://github.com/GPStarTechnologies/GPStar-Core-Source). No project-wide license or artwork license has been adopted. Third-party material keeps its own terms. See [licensing and credits](docs/LICENSING.md) for what is known and what is still being reviewed.
