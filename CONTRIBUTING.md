# Contributing to ProtonLink

You do not need physical equipment to contribute. Start with the browser simulator or native desktop simulator, and keep live commands opt-in.

- Branch from main, open a focused pull request with the problem, proposed change and how it was tested, then delete the temporary branch after merging.
- Keep visual changes consistent with the approved asset-driven interface.
- Never bypass Field Lock, fresh telemetry checks or GPStar capability guards.
- Use sanitized equipment fixtures; do not include Wi-Fi passwords, private network details or personal logs.
- Report simulator tests separately from physical hardware observations.

Run `npm test` and `python3 -m unittest discover -s tests` from the repository root. See [development](docs/DEVELOPMENT.md) and [firmware setup](firmware/README.md) for native and browser build steps. GitHub Actions runs additional checks on PRs. The project license remains an owner decision; do not submit third-party artwork or code without clear permission and attribution.

For documentation changes, check local links, exact UI labels, and distinctions between the published prerelease, current source, simulation and hardware observations. Start with the [documentation index](docs/README.md).

## Reporting a bug

Include ProtonLink release, device type, GPStar pack/wand generation if known, Attenuator firmware/build and device protocol, steps to reproduce, expected and observed results. For connection problems include RSSI and whether the enclosure is metal. Remove credentials before posting.
