# Getting started

## Choose how to run ProtonLink

- **Browser, no hardware:** Open the [browser simulator](https://rstevens-dev.github.io/ProtonLink/). It starts in **OFFLINE SIMULATION**. Hold the watch face for two seconds to unlock; try music or the simulated pack buttons. It uses the approved Beta 1 artwork, not every native watch setting.
- **Mac, no hardware:** Choose the Apple Silicon or Intel build in [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases). The [Mac simulator](../firmware/README.md#native-macos-simulator) runs the native watch UI in simulation by default.
- **Physical watch:** Use the **Waveshare ESP32-S3-Touch-AMOLED-2.06** only. Download the watch ZIP and its checksum file from the same [release](https://github.com/RStevens-dev/ProtonLink/releases), then follow [installing a release ZIP](../firmware/README.md#install-a-release-zip). The [web flasher](BROWSER_FLASHER.md) is available as a development preview, not as part of the published beta.

Read the [release status](RELEASE_STATUS.md) before flashing. The software is
a prerelease; a successful build is not evidence that your rig was tested.

## Connect to GPStar

On the offline watch, open **Connection** and enter the Attenuator network
name, password (blank for an open network), and actual HTTP status URL, such
as `http://192.168.1.2/status` if that is your device's address. Choose
**Save & Restart**, then confirm telemetry while Field Lock is still engaged.
If your link is weak, move the antenna clear of metal.

For a browser or Mac on the Attenuator network, start with the [read-only local
bridge](LIVE_INTEGRATION.md). Only opt into live commands when you intend to
control the physical equipment, and verify the reported result after a request.

Next: [compatibility](COMPATIBILITY.md) · [track library](TRACK_LIBRARY.md) ·
[troubleshooting](TROUBLESHOOTING.md).
