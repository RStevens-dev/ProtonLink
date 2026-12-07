# Release status and verification

**[Download ProtonLink 2.0 Beta 2](https://github.com/RStevens-dev/ProtonLink/releases/tag/v2.0.0-beta.2).** This is a public prerelease, not a stable release. Download the Watch ZIP and `SHA256SUMS.txt` from the same release. Install only on the **Waveshare ESP32-S3-Touch-AMOLED-2.06**. See [installation](../firmware/README.md#install-a-release-zip) and [backup and recovery](BROWSER_FLASHER.md#usb-settings-and-recovery) before writing firmware.

## What was tested on a real rig?

On December 5, 2026, the owner reported that Beta 2 passed the applicable bench checks on the project's **GPStar I reference rig with GPStar firmware 6.2.2**. That includes backup and install, a locked boot, settings retention and recovery, first connection, reconnect without replaying a command, and USB settings transfer. [Read the bench report](https://github.com/RStevens-dev/ProtonLink/issues/35#issuecomment-7440617844).

The exact watch revision, browser version, and separate board or Attenuator build IDs weren't recorded for this result. It doesn't cover GPStar II, a separate test of the original Wireless Adapter, or the hosted browser installer. [See outstanding hardware checks](https://github.com/RStevens-dev/ProtonLink/issues/35).

## What changed after the Beta 2 download?

- **Watch battery readings:** The owner's Beta 2 Power view showed dashes. After installing development build `5c08713`, the owner reported that battery percentage, voltage, USB power, and charge state appeared. That fix is in newer source, not in the Beta 2 ZIP. Low-battery warning and separate battery-only and USB-connected checks remain open. [Battery issue](https://github.com/RStevens-dev/ProtonLink/issues/56) · [Bench tracker](https://github.com/RStevens-dev/ProtonLink/issues/35).
- **Pack temperature:** Newer source hides measured Pack Temp unless the connected pack is identified as GPStar II. It does not hide venting or overheat status. The change passed automated tests; the GPStar II sensor still needs a physical check. [Pack Temp issue](https://github.com/RStevens-dev/ProtonLink/issues/57).

GitHub Actions results and emulator runs are software evidence, not additional tested rigs. [Check compatibility](COMPATIBILITY.md) or see [deployment](DEPLOYMENT.md) for how the release archives are verified.
