# Contribute to ProtonLink

You don't need a watch or pack to help. Start in the browser or Mac simulator. If you find a problem, include a short description, what you expected, and how to reproduce it.

## Make a change

1. Find the GitHub issue or open one for a substantial change. Say what will count as done.
2. Work on `dev`. Keep `main` for reviewed releases. Link the issue from your commit or pull request.
3. Run `npm test` and `python3 -m unittest discover -s tests`. Use the [development guide](docs/DEVELOPMENT.md) for additional build and test steps.
4. Record what passed, what didn't, and what you couldn't test. Close a software issue once its software checks pass. Track physical testing separately in [#35](https://github.com/RStevens-dev/ProtonLink/issues/35).

Keep simulation separate from live equipment. Don't bypass Field Lock, freshness checks, or the checks for controls the pack actually supports. See [AGENTS.md](AGENTS.md) for implementation details.

## Report a problem

Tell us the ProtonLink build and whether you saw the problem in simulation or on a real device. For hardware, include the watch, pack and wand models, firmware versions, and Wi-Fi device build if you know them. For a connection issue, note signal strength and whether a metal enclosure might matter.

Don't post passwords, private network details, device identifiers, or raw flash backups. Use the [physical checklist](docs/ROADMAP.md#hardware-acceptance-checklist) for rig results. Record **pass**, **fail**, or **not run**.

## Submit a theme

Use the [visual editor kit](tools/visual-editor/README.md). Include the editable source, a preview, and credits and reuse terms for anything you imported. Keep the existing size, names, touch targets, and control behavior. A link to an asset isn't permission to redistribute it. See [licensing and credits](docs/LICENSING.md).

## Update the docs

Use the label that appears on screen. Put user steps and warnings first, and say whether they apply to `dev` or to a published release. Keep technical handoff notes in [AGENTS.md](AGENTS.md) and update links when you change a heading.
