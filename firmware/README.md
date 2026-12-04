# ProtonLink native watch — hardware bring-up

Target: Waveshare ESP32-S3-Touch-AMOLED-2.06 with a 410 × 502 QSPI AMOLED and 8 MB octal PSRAM. The Waveshare BSP v2 initializes the panel and touch. BSP 2.0.1 probes CST820B- and FT5x06-compatible touch controllers. Record the detected controller from the boot log when validating a board revision. ESP-IDF Component Manager installs it and LVGL 9.5.0. The vendor lists 32 MB flash and configures its LVGL demo for 16 MB. ProtonLink uses the same 16 MB flash setting and reserves space for a 4 MiB factory app and four local track-library profiles.

## Install a release ZIP

Use a USB data cable and the exact Waveshare ESP32-S3-Touch-AMOLED-2.06. Verify
the ZIP using the [published checksum](../docs/DEPLOYMENT.md#verify-a-download)
before extracting. Check the [release status](../docs/RELEASE_STATUS.md) to
avoid confusing a CI artifact with a public release. If upgrading, make a
flash backup first using [Espressif's read-flash instructions](https://docs.espressif.com/projects/esptool/en/release-v4/esp32s3/esptool/basic-commands.html#read-flash-contents-read-flash).
Keep backups private: they may contain Wi-Fi credentials and saved settings.
Do not erase the whole flash to upgrade. Preserving NVS sectors is not a
guarantee that settings migrate across partition layouts.

With the ESP-IDF 5.4.3 environment active, run the following **from the
extracted Beta 1 watch ZIP directory**, replacing `YOUR_PORT` with the watch
serial port (for example `/dev/cu.usbmodem…` on macOS or `COM5` on Windows):

```sh
esptool.py --chip esp32s3 --port YOUR_PORT write_flash --flash_mode dio --flash_size 16MB --flash_freq 80m 0x0 bootloader/bootloader.bin 0x8000 partition_table/partition-table.bin 0x50000 protonlink_watch.bin
```

Those addresses and flags were checked against Beta 1's packaged
`flasher_args.json`; for any other build, use that build's own manifest.
After restart, confirm Field Lock before connecting to equipment. If it does
not boot, stop and confirm the board model, image manifest, and serial port
before trying again; do not erase flash as a first recovery step.

## Build / flash

Install [ESP-IDF 5.4.3](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/get-started/index.html), matching CI, and activate its environment. From the repository root, install the [artwork exporter prerequisites](../docs/ASSET_DRIVEN_UI.md#generate-and-edit-the-artwork) before building. Connect the watch over USB with a data cable.

```sh
python tools/visual-editor/export_pack.py
cd firmware
idf.py set-target esp32s3
idf.py build
idf.py -p YOUR_PORT flash monitor
```

Replace `YOUR_PORT` with the watch's USB serial port. Use **Ctrl+]** to leave the monitor. If upgrading from an earlier ProtonLink build, keep a flash backup first. The new partition table moves the app start, so use the full `idf.py flash` command to update the bootloader, partition table and app together.

The [Native watch build workflow](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml) also publishes `protonlink-watch-build` for successful builds. The archive includes the app, bootloader, partition table and `flasher_args.json` with flash addresses.

The watch starts on Field Lock. Without an equipment link, readings are unavailable and equipment commands are disabled.

## Direct telemetry

When the watch is offline, tap **Connection** on Field Lock, More, or Setup. Enter the Attenuator Wi-Fi network name, password, and actual HTTP status URL, then choose **Save & Restart**. For an open network, leave the password blank. Existing saved settings take precedence over defaults supplied in `idf.py menuconfig`. Beta downloads ship with blank connection defaults.

In Mac simulation, settings stay in memory. Mac live mode uses the local bridge and requires explicit command opt-in.

## Supported watch commands

Beta downloads enable GPStar commands at build time. Hold Field Lock for two seconds to unlock and hold START, STOP, or VENT for one second. Audio, Music, and Stream controls use the connected device's reported capabilities and live state. The watch checks fresh telemetry, serializes requests, and does not retry commands blindly. Current main rearms the physical watch after fresh equipment status returns if Field Lock is released, outside connection tools; stale requests are invalidated. Beta 1 requires a lock/unlock cycle after disarming. Unsupported controls stay disabled. See the [hardware capability matrix](../docs/GPSTAR_HARDWARE_CAPABILITIES.md) for the equipment distinction.

## Convention display and watch battery

In development builds, **Setup → Display → Convention Display** enlarges the
watch status header and uses brighter text on black. It also suppresses
automatic face changes and reduces face motion while enabled. The watch
remembers the preset without changing your other display settings. Turn it
off to restore those settings. It does not change Field Lock or any command
permission.

The watch header shows **WATCH LOW** (or **LOW BAT** next to the connection
shortcut) at 15% or less when a valid watch battery reading is available and
the watch is unplugged and not charging. This is the watch battery, not the
GPStar pack battery. Check **More → Power** for the watch reading. The
indicator is hidden for missing/unknown values; confirm the behavior on
hardware before relying on it at an event.

## Merge gates and next steps

- Flash the actual Waveshare board and record its revision, detected touch controller, cold boot, host reboot, edge touch and Field Lock hold results.
- Verify direct read-only status and reconnect on hardware; verify setup, saved settings and reconnect after reboot.
- Verify the native Pack and Audio layouts and touch gestures; verify command outcomes and test every supported command on GPStar V1.
- Verify watch battery reporting and low-battery indication on the board; validate readability outdoors and with gloves. Dimming, sleep/wake and OTA are separate follow-ups.
- Record the installed pack, wand and Attenuator versions and verify each supported control against the resulting telemetry. Capture internal RAM and PSRAM during reconnect and track sync, then measure battery draw before tuning dimming or sleep.

Reference: https://github.com/waveshareteam/ESP32-S3-Touch-AMOLED-2.06/tree/main/examples/esp-idf/02_lvgl_demo_v9

## Native navigation

The native watch and Mac simulator share 16 screens. Eight use artwork: Field Lock, Pack, Audio Mixer, Audio Options, Music, More, Stream, and the three-page Sensors screen. The other eight are Setup, Display Settings, Pack Connection, Connection Editor, Wi-Fi Discovery, Track Library, Track Tools, and Catalog Editor.

- **Pack** shows live pack status and START, STOP, and VENT. Pack configuration is handled on mobile.
- **Audio Mixer → Audio** opens Audio Options with four presets and temporary reduction or restore. Music has mute, repeat, and shuffle above the track readout and Stop in the transport row.
- **Sensors** uses arrows to page through live readings, pack and wand diagnostics, and watch power. **More → Power** opens page 3 directly.
- **More → Setup** includes default landing and connection settings. Setup returns to More. Connection is available from Field Lock, More, and Setup while the equipment link is down. Display Settings offers the PKE Monitor Field Lock face, dynamic faces, and swipe navigation.
- **Music → Track List** opens Track Library. Track Tools includes playlist and profile controls, with edits handled by Catalog Editor.

The browser bench keeps its own layout for equipment simulation and fault testing.

Track Tools can edit the current track title, import TXT, CSV, JSON, and M3U/M3U8 text, or read device titles from `/config/device`. On desktop, paste into the import editor with Command+V or Control+V. Explicit IDs must be within the reported range, and device names retain positional mapping. Local titles take precedence. Search matches the displayed title or track ID. Playlists preserve order and can be edited by holding their row. Four named pack-library profiles group local titles, favorites, and playlists. The Attenuator endpoint comes from the watch connection settings. The ESP32 saves local metadata when flash storage permits. Beta 1 caches synced titles for the session; current main saves them separately per profile in NVS. Physical reboot validation is outstanding.

Music and Stream options use reported OpenAPI PUT routes and current compatible telemetry. The watch reads OpenAPI into a bounded PSRAM buffer and checks the device’s reported stream modes when present. Optional controls remain unavailable when the equipment lacks those routes or the relevant state. Stream changes require an explicit telemetry window. The command queue rechecks the route and lock epoch before dispatch.

The native views use the same face concepts and telemetry, with independent LVGL layouts. Physical display and touch validation, hardware capability testing, and browser-only file pickers and configuration tools remain separate.

## Native desktop live equipment testing

The native Mac executable can now connect to the **local ProtonLink bridge** and send real GPStar commands. This is opt-in. The existing plain `./ProtonLinkDesktop` command still uses simulated telemetry and never reaches hardware.

Connect the Mac to the Attenuator's Wi-Fi. In a Terminal inside the ProtonLink source checkout start the bridge **with command support**:

```sh
python3 scripts/live_bridge.py --host DEVICE.local --enable-commands
```

Replace DEVICE.local with your actual Attenuator hostname or use its IP address with --host. The bridge resolves the hostname for each request; the default example is 192.168.1.2. The `.local` hostname is **not** your Wi-Fi SSID; the Mac must already be connected to a network that can reach the Attenuator. In a second Terminal, from the directory containing the native Mac executable:

```sh
./ProtonLinkDesktop --live-control
```

The app shows **LIVE GPSTAR CONTROL** in its window title. On macOS, **No Internet Connection** while joined to the Attenuator Wi-Fi is expected for an isolated pack network. You must still start the Python bridge separately. The watch's Connection screen is not used to connect the live Mac app. For telemetry-only native desktop testing, use `--live` and omit `--enable-commands` on the bridge. The desktop connects only to `127.0.0.1` and port `8080` by default; use `--bridge-port 8081` with a bridge started with `--port 8081` if port 8080 is occupied. It does not connect directly to the Attenuator and does not store the equipment password. The `Connection` screen is used by the physical watch, not by this native desktop bridge mode.

Live telemetry polls every two seconds; lost or stale telemetry locks the controls. Commands require the Field Lock unlock gesture, the existing command eligibility checks, a new fresh status check before submission and a bridge started with `--enable-commands`. START, STOP and VENT still require their one-second holds. Volume requests advance only after checking each reported step; no blind retries are made. Explicitly check the pack after any unknown or merely acknowledged outcome. Optional controls are enabled only when advertised in OpenAPI and permitted by telemetry; unavailable routes remain disabled. The desktop remains a development controller, not a field-ready safety device.

The live transport uses libcurl and the local Python bridge. A regular desktop run remains fully simulated; its 0–3 scenario keys are ignored in live mode.

## Native macOS simulator

The desktop target compiles the same watch UI and control sources as the ESP32, using LVGL 9.5 and SDL2 in a 410 × 502 window with simulated telemetry. It defaults to simulated telemetry. Explicit Mac live-control mode uses the local bridge. Download the appropriate Apple Silicon (arm64) or Intel (x86_64) artifact from the Native desktop simulator GitHub Actions workflow after it passes. Extract both ZIP layers if necessary, keep the executable in the extracted folder, and run from Terminal:

```sh
cd /path/to/dist
./ProtonLinkDesktop
```

The artifacts are ad-hoc signed development executables, not notarized Mac apps. Alternatively build locally with Homebrew:

```sh
xcode-select --install # if the Command Line Tools are missing
brew install cmake
cmake -S firmware/desktop -B build-desktop
cmake --build build-desktop --parallel
./build-desktop/ProtonLinkDesktop
```

Hold the Field Lock screen for two seconds to unlock. Choose Field Lock from More to lock again. Drag sliders and release. Press 0 for link loss, 1 for normal link, 2 for firing, 3 for critical/lockout, Escape to quit. Simulated vent lasts four seconds. The desktop does not model network latency or physical display/touch/battery characteristics.

SDL2 is fetched at build time and linked statically. CI tests both the original executable and the signed, extracted ZIP. For a separate bounded LVGL pool test:

```sh
cmake -S firmware/desktop -B build-bounded -DPROTONLINK_BOUNDED_MEMORY=ON
cmake --build build-bounded --parallel
./build-bounded/ProtonLinkDesktop --smoke
```

The 2 MiB pool is a provisional UI regression budget, not a model of total ESP32 memory or DMA requirements. Smoke testing exercises LVGL pointer holds, link-loss locking and simulated telemetry states and reports LVGL pool usage; it does not replace physical touch and network tests. Watch startup logs report internal RAM and PSRAM free, largest free block and historical minimum free at display/UI/network initialization. Confirm actual memory budgets on hardware.

### Beta follow-up: reconnection and track cache

The physical watch restores command authorization after a verified equipment status response when Field Lock is already released, except in connection setup and Wi-Fi scan screens. Field Lock remains authoritative; queued commands from an interrupted connection are not replayed. Device track titles are saved separately per pack profile in watch NVS after a successful sync; local title overrides still take priority. A failed import keeps the previous cache; a failed flash write is reported explicitly. The desktop test backend simulates profile storage in memory, not across process restarts. Bench-test a compatible upgrade without erasing NVS to verify that saved settings and titles survive; do not assume preservation across partition changes.
