# ProtonLink release notes template

Replace bracketed prompts before publishing. Describe only what ships in this version; list source-only work separately or leave it out. Link each resolved issue to the verification that supports closing it.

## ProtonLink [version] ([stable or prerelease], [date])

**For GPStar owners:** [Plain-language summary of what changed on the watch, simulator, or Visual Editor.]

**Action before updating:** [State whether settings were preserved in a tested upgrade, whether changed flash layout might affect settings, or whether preservation was not tested. Put the backup instructions here if anything may be overwritten.]

### Download and install

- Watch: [link to the versioned Watch ZIP] and [link to checksums from the same release]; **Waveshare ESP32-S3-Touch-AMOLED-2.06 only**.
- Mac and other downloads: [list actual builds, architectures, editor/theme bundles, and prerequisites; omit anything not shipped].
- Follow the [installation and connection guide](GETTING_STARTED.md). [If this release includes a verified installer, link it and name supported browsers; otherwise link the documented command-line method.]
- **Rollback:** [Link the previous version and the tested recovery instructions. Identify when a backup from the exact same watch is needed and what data a restore replaces.]

### What was tested

| Device or workflow | Exact hardware / firmware / build | Result | Evidence |
| --- | --- | --- | --- |
| Watch install, settings preservation, and recovery | [watch revision, previous version, tested artifact] | [pass / fail / not run] | [bench issue or notes] |
| GPStar connection, supported controls, and reconnect | [pack and wand boards/firmware, Wi-Fi device and firmware, test method] | [pass / fail / not run] | [compatibility notes] |
| Browser and desktop simulator | [browser / OS / app version] | [pass / fail / not run] | [CI run or manual results] |
| Editor and theme bundle | [editor version, packs tested] | [pass / fail / not run] | [CI run or manual results] |

Use [the compatibility matrix](COMPATIBILITY.md) to distinguish physically verified rigs from simulation-only or untested configurations. A passing simulator or build is not a hardware result.

### Attribution

- [Link the project's attribution inventory at this tag. List any additions or exceptions for the assets shipped, and point to the notices included in the native archives. Do not imply the artwork or its marks have new reuse terms unless an explicit grant was approved and documented.]

### Known limits and help

- [What is still untested or unsupported, and any workaround.]
- [Link open issues affecting owners; give an exact version to include when reporting a problem.]
- [Troubleshooting](TROUBLESHOOTING.md) · [GitHub issues](https://github.com/RStevens-dev/ProtonLink/issues)
