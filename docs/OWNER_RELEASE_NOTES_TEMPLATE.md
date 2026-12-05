# Release notes template

Fill in the brackets. Describe what's in this download, not everything on `dev`.

## ProtonLink [version] ([beta or stable], [date])

**What's new:** [What will a watch, simulator, or editor user notice?]

**Before you update:** [Say whether settings were retained in a tested upgrade, may be overwritten by a layout change, or haven't been tested. Tell readers to back up the exact watch and keep the backup private.]

### Download and install

- **Watch:** [Watch ZIP] and [matching SHA256SUMS.txt]. For the **Waveshare ESP32-S3-Touch-AMOLED-2.06** only. See [Getting started](GETTING_STARTED.md).
- **Mac and themes:** [List the builds and bundles actually included, with the right Mac architecture and any requirements.]
- **Roll back:** [Link the previous version and the recovery steps. Say if a backup from the exact same watch is required and what will be overwritten.]

### What was tested

| Check | Exact build and setup | Pass, fail, or not run | Evidence |
| --- | --- | --- | --- |
| Watch install, settings and recovery | [board, firmware and file hash] | [result] | [bench record] |
| GPStar connection, controls and reconnect | [pack, wand, Wi-Fi device and firmware] | [result] | [compatibility report] |
| Browser and Mac simulators | [browser, OS and app version] | [result] | [CI or test log] |
| Editor and theme packs | [editor version and packs] | [result] | [CI or test log] |

Don't count a simulator result as a real-device test. See [compatibility](COMPATIBILITY.md).

### Attribution

[Link the credits and package notices for this version. Note any changes to reuse terms only if they were approved, and state which files they cover.]

### Known limits and help

[Name anything still untested, a workaround if there is one, and which version to include in a report.] See [troubleshooting](TROUBLESHOOTING.md) or [GitHub issues](https://github.com/RStevens-dev/ProtonLink/issues).
