# Get started with ProtonLink

ProtonLink puts your GPStar pack's status and supported controls on a watch. It runs locally without an account. Install it on the watch only, not on the pack, wand, or Attenuator.

## Choose how to try it

- **Without hardware:** Open the [browser simulator](https://rstevens-dev.github.io/ProtonLink/). It starts in **OFFLINE SIMULATION**. In builds with **Practice with a virtual pack**, you can rehearse setup and a dropped connection. Hold the watch face for two seconds to try the simulated controls.
- **On a Mac:** Download the Apple Silicon or Intel build from [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases) and follow the [Mac simulator guide](../firmware/README.md#native-macos-simulator).
- **On a watch:** Check [release status](RELEASE_STATUS.md), then follow the steps below.

## Identify your hardware

- **Watch:** Match the exact model **Waveshare ESP32-S3-Touch-AMOLED-2.06** to the [photo gallery](https://www.waveshare.com/esp32-s3-touch-amoled-2.06.htm) and [port diagram](https://www.waveshare.com/wiki/ESP32-S3-Touch-AMOLED-2.06). Do not flash a different watch.
- **Cable:** Use a USB-C **data** cable. A charge-only cable will not show a USB serial port.
- **GPStar Wi-Fi:** Identify the [Attenuator](https://gpstartechnologies.com/products/attenuator), [original Wireless Kit](https://gpstartechnologies.com/products/proton-pack-wireless-kit), or [GPStar II pack board](https://gpstartechnologies.github.io/GPStar-Core-Source/PACK_2_PCB/). The pack shell does not identify the board inside.
- **Firmware:** Open the GPStar web interface on a phone or computer. Check that it shows your pack's status, not just a web page. Note the Wi-Fi device's firmware build and compare your rig with the [compatibility matrix](COMPATIBILITY.md).

## Pick the connection that matches your rig

These are defaults for the gear's own Wi-Fi. If it joins a router or hotspot, use that network name and the GPStar device's actual address.

| GPStar setup | Wi-Fi network | Example Status URL | ProtonLink testing |
| --- | --- | --- | --- |
| GPStar I + Attenuator | Attenuator network, often `GPStar_Attenuator` | `http://192.168.1.2/status` | Owner-reported Beta 2 pass on the GPStar I reference rig with GPStar firmware `6.2.2`. See [what was tested](RELEASE_STATUS.md#what-was-tested-on-a-real-rig). |
| GPStar I + Wireless Adapter | Adapter network; older builds may show `ProtonPack_####` | `http://192.168.1.2/status` | Not tested separately on hardware. |
| GPStar II + Attenuator | Attenuator network; the pack's built-in Wi-Fi normally turns off | `http://192.168.1.2/status` | Not tested on hardware. |
| GPStar II without an Attenuator | Pack network, often `GPStar_Pack2` | `http://192.168.1.4/status` | Not tested on hardware. |
| No GPStar Wi-Fi, or unknown board | Use the simulator until you identify a compatible connection | None | No live setup documented. |

[GPStar Attenuator and legacy Wi-Fi guide](https://gpstartechnologies.github.io/GPStar-Core-Source/WIRELESS_OPERATION/) · [GPStar II Wi-Fi guide](https://gpstartechnologies.github.io/GPStar-Core-Source/WIRELESS_GPSTAR_II/)

## Install the watch build

1. Download the Watch ZIP and checksum file from the **same** [ProtonLink release](https://github.com/RStevens-dev/ProtonLink/releases). The verified public prerelease is [Beta 2](https://github.com/RStevens-dev/ProtonLink/releases/tag/v2.0.0-beta.2).
2. Follow the [release ZIP installation guide](../firmware/README.md#install-a-release-zip). Back up the watch before writing or updating. Keep the backup private: it can contain Wi-Fi credentials and the original watch software. Read any settings warning before continuing.
3. After restart, check that **Field Lock** is on. Use the [browser flasher guide](BROWSER_FLASHER.md) for the local installer and practice options. The hosted installer has not been physically verified.

## Connect and use your pack

1. Make sure the GPStar web page shows up-to-date pack status on a phone or computer joined to the same network. Use **HTTP**, not HTTPS, for the device address.
2. On the watch, open **Connection**. Scan for Wi-Fi or enter the network name, then enter the password and **Status URL**. Choose **Save & Restart**.
3. Check that the watch shows your pack's current state while still in Field Lock. Development builds show **PACK LIVE** when they have fresh status. Wi-Fi alone does not prove the pack is reachable. A private GPStar network may show “no internet.”
4. When ready for live control, hold the Field Lock face for two seconds to unlock. Controls depend on fresh status, equipment capabilities, and the pack's current state. Check the prop after sending a command; do not bypass disabled controls.

The browser and Mac use a separate [local bridge](LIVE_INTEGRATION.md), not the watch's connection settings.

[Troubleshooting](TROUBLESHOOTING.md) · [Track titles](TRACK_LIBRARY.md)
