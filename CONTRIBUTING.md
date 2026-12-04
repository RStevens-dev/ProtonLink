# Contributing to ProtonLink

You do not need physical equipment to contribute. Start with the browser simulator or native desktop simulator, and keep live commands opt-in.

- Reuse `dev` for integration and keep `main` for verified releases. Link each focused change to its issue, and use a reviewed `dev` → `main` pull request to promote a release.
- Keep visual changes consistent with the approved asset-driven interface.
- Never bypass Field Lock, fresh telemetry checks or GPStar capability guards.
- Use sanitized equipment fixtures; do not include Wi-Fi passwords, private network details or personal logs.
- Report simulator tests separately from physical hardware observations.

Run `npm test` and `python3 -m unittest discover -s tests` from the repository root. See [development](docs/DEVELOPMENT.md) and [firmware setup](firmware/README.md) for native and browser build steps. GitHub Actions runs additional checks on PRs. The project license remains an owner decision; do not submit third-party artwork or code without clear permission and attribution.

For documentation changes, check local links, exact UI labels, and distinctions between the published prerelease, current source, simulation and hardware observations. Start with the [documentation index](docs/README.md).

## Track work in GitHub Issues

Use an existing issue or open one before substantial work. Record the
problem, acceptance checks and any decision a future maintainer will need.
Link the relevant issue from the change or pull request. When the work is
verified, record what changed, which software checks passed, and any known
limits before closing it. A pending physical test does not block development
on `dev` or closure of a software issue that meets its software criteria.
Move outstanding hardware checks to the [physical bench tracker](https://github.com/RStevens-dev/ProtonLink/issues/35).
Builds and simulated results do not establish physical compatibility or
release readiness.

## Reporting a bug

Include ProtonLink release, device type, GPStar pack/wand generation if known, Attenuator firmware/build and device protocol, steps to reproduce, expected and observed results. For connection problems include RSSI and whether the enclosure is metal. Remove credentials before posting.

## Submitting a theme or rig result

For artwork, use the [visual editor kit](tools/visual-editor/README.md).
Supply editable sources, a preview and the provenance of any imported assets.
Match the existing slot names and dimensions and keep layout and behavior intact.
Only submit material you can contribute; a source URL alone is not permission
to redistribute. See [branding provenance](docs/BRANDING.md).

For a rig test, use the [hardware acceptance checklist](docs/ROADMAP.md#hardware-acceptance-checklist)
and record pass, fail or not run with the exact board and firmware versions.
Post to [the physical bench tracker](https://github.com/RStevens-dev/ProtonLink/issues/35)
or use the rig-test issue form when available. Omit credentials, private
network identifiers and backup images. Do not count simulation as a rig test.
