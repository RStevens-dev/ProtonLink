# Getting started

## Try it without equipment

Open the [browser simulator](https://rstevens-dev.github.io/ProtonLink/). It starts offline, with a simulated pack. Hold the watch face for two seconds to unlock and explore the controls. The browser targets the last published Beta 1 artwork. Some native utility controls and rendering still need parity verification. The [Mac simulator](../firmware/README.md#native-macos-simulator) shares the native watch UI.

## Install the physical watch

Use the [GitHub release](https://github.com/RStevens-dev/ProtonLink/releases) for the Waveshare ESP32-S3-Touch-AMOLED-2.06, not a different screen or board. Verify the release checksum, use a USB data cable and follow the [firmware flashing instructions](../firmware/README.md#build--flash). Back up your existing flash before changing partition layouts. Do not erase NVS during a compatible firmware update if you want to preserve settings. The web flasher is not part of the current beta.

## Connect to GPStar

On the offline watch, open Connection, enter the Attenuator's Wi-Fi name and password (blank for open Wi-Fi), and its actual HTTP status URL. For example, `http://192.168.1.2/status` if that is the address of your device. Save and restart. Confirm telemetry before unlocking Field Lock. Keep the antenna clear of metal enclosures.

For browser or Mac live testing, connect your computer to the equipment network and start the [local bridge](LIVE_INTEGRATION.md) from a source checkout. Begin read-only:

```sh
python3 scripts/live_bridge.py --host 192.168.1.2
```

Replace the example IP with your own address or resolvable hostname. Open http://127.0.0.1:8080/simulator/ and select Equipment connection. Add `--enable-commands` only when you intend to test actual hardware. A bridge acknowledgement does not prove actuation; check reported state.

See [compatibility](COMPATIBILITY.md), [track library](TRACK_LIBRARY.md), [troubleshooting](TROUBLESHOOTING.md) and the [native watch guide](../firmware/README.md).
