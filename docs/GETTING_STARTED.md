# Get started with ProtonLink

ProtonLink puts the status and supported controls of your GPStar **proton pack prop** on your wrist. It runs locally and does not require an account. You install ProtonLink on the watch, **not** on your GPStar pack, wand, or Attenuator.

## Choose how to try it

- **No hardware:** Open the [browser simulator](https://rstevens-dev.github.io/ProtonLink/). It starts in **OFFLINE SIMULATION**; use **Practice with a virtual pack** to rehearse setup or a dropped link, or hold the watch face for two seconds to unlock and try music or simulated pack controls.
- **Mac:** For the native watch interface in simulation, pick the Apple Silicon or Intel build in [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases) and see the [Mac simulator guide](../firmware/README.md#native-macos-simulator).
- **Wearable watch:** Follow the checklist below. Check [release status](RELEASE_STATUS.md) to see what was tested in the build you can actually download.

## Identify your hardware

Use the manufacturer photos to match the model and ports. A familiar pack shell tells you nothing about the board inside.

- [ ] **Watch:** the **Waveshare ESP32-S3-Touch-AMOLED-2.06**. Match the exact model name against the [Waveshare photo gallery](https://www.waveshare.com/esp32-s3-touch-amoled-2.06.htm) and [port diagram](https://www.waveshare.com/wiki/ESP32-S3-Touch-AMOLED-2.06). Do not flash a different size or model.
- [ ] **USB cable:** a known-good USB-C **data** cable for the watch (charge-only cables will not show a USB serial port) and an available data port on your computer.
- [ ] **GPStar network device:** identify your external [Attenuator](https://gpstartechnologies.com/products/attenuator), [original GPStar Wireless Kit](https://gpstartechnologies.com/products/proton-pack-wireless-kit), or [GPStar II pack board](https://gpstartechnologies.github.io/GPStar-Core-Source/PACK_2_PCB/). Each link shows the actual equipment or board.
- [ ] **Firmware/build:** open the equipment's normal GPStar web interface from a phone or computer. Confirm it shows **your** pack's status, note the firmware build for the device running Wi-Fi, and compare your pack, wand, and Wi-Fi device with the [compatibility matrix](COMPATIBILITY.md). A web page loading does not prove that the Attenuator or adapter is synchronized with the pack.

## Pick the connection that matches your rig

These are **example addresses on the gear's own Wi-Fi**. On a router or hotspot, substitute the network name and actual device address. Follow your GPStar manual for Wi-Fi configuration; do not guess the password or assume a saved address belongs to the right pack.

| My rig | Network to join | Status URL to enter on the watch | ProtonLink evidence |
| --- | --- | --- | --- |
| GPStar I + Attenuator | Attenuator's configured Wi-Fi, often `GPStar_Attenuator` | `http://192.168.1.2/status` at the default device address | One reference setup with a non-motion wand and Attenuator build `V6_20260714071426` was tested. See the matrix for feature-level results. |
| GPStar I + Wireless Adapter | Adapter's configured Wi-Fi. Older builds can show `ProtonPack_####`. | `http://192.168.1.2/status` at the default device address | Not separately bench-verified with ProtonLink. |
| GPStar II + Attenuator | Use the Attenuator network; the pack's built-in Wi-Fi normally turns off. | `http://192.168.1.2/status` at the default Attenuator address | Not bench-verified with ProtonLink. |
| GPStar II without an Attenuator | Pack's built-in network, often `GPStar_Pack2` | `http://192.168.1.4/status` at the default pack address | Not bench-verified with ProtonLink. |
| No GPStar Wi-Fi interface, or can't identify the board | Use the simulator until you identify the rig or add the appropriate interface. | None | No live setup documented. |

[Official Attenuator/legacy Wi-Fi guide](https://gpstartechnologies.github.io/GPStar-Core-Source/WIRELESS_OPERATION/) · [Official GPStar II networking guide](https://gpstartechnologies.github.io/GPStar-Core-Source/WIRELESS_GPSTAR_II/)

## Install the watch build

1. Get the Watch ZIP and checksum file from the **same** [ProtonLink release](https://github.com/RStevens-dev/ProtonLink/releases).
2. Follow the [release ZIP installation guide](../firmware/README.md#install-a-release-zip). Use a backup before writing or updating and keep it private: the original watch software and Wi-Fi credentials can be in it. Read any settings warning before proceeding.
3. After reboot, make sure the watch starts in **Field Lock**. The [browser flasher](BROWSER_FLASHER.md) is a separate development preview pending a [physical bench test](https://github.com/RStevens-dev/ProtonLink/issues/35).

## Connect and use your pack

1. Put your GPStar equipment in its normal operating configuration. A phone or computer on the same network should be able to load the GPStar web page over **HTTP** and show current equipment status.
2. On the watch, open **Connection**. Scan for the Wi-Fi network or enter its name, then enter the password and **Status URL** from your network path above. Choose **Save & Restart**.
3. Verify the Field Lock display reports fresh GPStar status for the intended pack. Wi-Fi connection by itself does not mean the watch can reach the pack. A phone reporting “no internet” on a private GPStar network can be normal. If status fails, confirm the network name and URL, turn off automatic network switching if your test device leaves the network, and check the GPStar web interface again.
4. For live control, unlock Field Lock when ready. Controls still depend on fresh status, what your equipment supports, and its current state. Skip unavailable controls and check the actual prop to confirm the result of a request. For an untested configuration, record your board and build plus what passed, failed, or wasn't run. Untested is not the same as confirmed support.

The browser and Mac do not use the watch's connection settings. For those, follow the [local bridge setup](LIVE_INTEGRATION.md).

[Fix a connection problem](TROUBLESHOOTING.md) · [Check supported features](COMPATIBILITY.md) · [Set up track titles](TRACK_LIBRARY.md)
