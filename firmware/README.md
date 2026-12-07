# ProtonLink watch and Mac simulator

ProtonLink firmware runs on the **Waveshare ESP32-S3-Touch-AMOLED-2.06**
watch. The Mac simulator runs the same watch interface in a window; it does
not replace a test on the real watch.

For a hardware test, the board has a 410 × 502 AMOLED display over QSPI and
8 MB octal PSRAM. ESP-IDF Component Manager installs LVGL 9.5.0 and the
Waveshare board support package. Version 2.0.1 checks for CST820B- and
FT5x06-compatible touch controllers. Record which one the boot log reports.
Waveshare lists 32 MB flash, but sets its demo to 16 MB. ProtonLink also
uses the 16 MB setting, with a 4 MiB firmware slot and four local track
library profiles.

## Install a release ZIP

Use a USB data cable and the exact watch model named above. This firmware
is not for the GPStar pack, wand, or any other ESP32-S3 board. Disconnect
those devices before selecting a USB port.

Check the [release status](../docs/RELEASE_STATUS.md) to distinguish the
public release from test builds. Download the release ZIP and its
[published checksum](../docs/DEPLOYMENT.md#verify-a-download), then verify the
ZIP before extracting it. Before upgrading, follow
[Espressif's backup instructions](https://docs.espressif.com/projects/esptool/en/release-v4/esp32s3/esptool/basic-commands.html#read-flash-contents-read-flash).
Keep backups private: they can contain Wi-Fi passwords and personal settings.
Do not erase the whole watch to upgrade. Even if the installer does not erase
settings directly, a different flash layout may leave them unavailable.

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

Install and activate [ESP-IDF 5.4.3](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/get-started/index.html)
to match the automated build. Install the
[tools used to generate watch artwork](../docs/ASSET_DRIVEN_UI.md#generate-and-edit-the-artwork).
Run the first command from the root of the repository. Connect only your
supported watch using a USB data cable before running the last command.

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

## Rehearse a native build without a watch

Use the local proof runner to check the real app binary in Espressif's
`esp-emu` (tested with 1.4.0 and its matching source `tools/` directory).
Install the Visual Editor's Python dependencies and use a clean ESP-IDF
5.4.3 build with blank Wi-Fi and status defaults. Do not connect USB or run
a flash command. From the repository root:

```sh
mkdir -p build
python tools/visual-editor/make_max_button_profile.py --out build/max-art-profile.json
python tools/visual-editor/export_pack.py --button-profile build/max-art-profile.json
(cd firmware && idf.py set-target esp32s3 && idf.py build)
python scripts/emulate_watch_review.py \
  --build firmware/build --sdkconfig firmware/sdkconfig \
  --esp-emu /path/to/esp-emu --cosim-tools /path/to/esp-emu-source/tools \
  --out build/native-max-art-proof
```

Omit the profile to proof a stock build. Choose a new output directory
each time. If the activated SDK Python does not include Pillow, run the
proof command with the Python interpreter you used to install the Visual
Editor dependencies. The runner checks the actual app size and SHA-256,
then saves five 410 × 502 screenshots, boot and panel logs, and
`proof.json`. It opens Field Lock with mocked touch, compares the
Music view before and after an offline hold, then visits Pack and Audio.
It does not verify a connected GPStar command, battery readings, or the
physical panel/touch controller.

## Direct telemetry

When the watch is offline, tap **Connection** on Field Lock, More, or Setup.
Enter the GPStar Wi-Fi name, password, and the device's actual HTTP
`/status` address. Leave the password blank for an open network. Choose
**Save & Restart**. Look for **PACK LIVE** on Field Lock in a development
build before unlocking. Saved settings override the build defaults in
`idf.py menuconfig`; public beta downloads do not include network details.

In Mac simulation, settings stay in memory. Mac live mode uses the local bridge and requires explicit command opt-in.

## Supported watch commands

Beta downloads can send GPStar commands. Hold Field Lock for two seconds
to unlock. Hold **START**, **STOP**, or **VENT** for one second to request
that action. Other controls depend on what your equipment supports and
its current state. The watch checks for recent status, sends one request
at a time, and does not automatically retry a command after a lost link.

Development builds can restore control after GPStar status returns, but
only if Field Lock is already off and you are not in the connection tools.
Beta 1 requires you to lock and unlock again after controls are disabled by
a lost link. See the [hardware capability matrix](../docs/GPSTAR_HARDWARE_CAPABILITIES.md)
for supported equipment.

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
- Check that live status arrives and controls respond correctly on hardware. Test the setup, saved settings, and reconnection after a reboot.
- Verify the native Pack and Audio layouts and touch gestures; verify command outcomes and test every supported command on GPStar V1.
- Verify watch battery reporting and low-battery indication on the board; validate readability outdoors and with gloves. Dimming, sleep/wake and OTA are separate follow-ups.
- Record the installed pack, wand and Attenuator versions and verify each supported control against the resulting telemetry. Capture internal RAM and PSRAM during reconnect and track sync, then measure battery draw before tuning dimming or sleep.

[Waveshare board demo for ESP-IDF](https://github.com/waveshareteam/ESP32-S3-Touch-AMOLED-2.06/tree/main/examples/esp-idf/02_lvgl_demo_v9)

## Native navigation

The native watch and Mac simulator share 16 screens. Eight use artwork: Field Lock, Pack, Audio Mixer, Audio Options, Music, More, Stream, and the three-page Sensors screen. The other eight are Setup, Display Settings, Pack Connection, Connection Editor, Wi-Fi Discovery, Track Library, Track Tools, and Catalog Editor.

- **Pack** shows live pack status and START, STOP, and VENT. Pack configuration is handled on mobile.
- **Audio Mixer → Audio** opens Audio Options with four presets and temporary reduction or restore. Music has mute, repeat, and shuffle above the track readout and Stop in the transport row.
- **Sensors** uses arrows to page through live readings, pack and wand diagnostics, and watch power. **More → Power** opens page 3 directly.
- **More → Setup** includes default landing and connection settings. Setup returns to More. Connection is available from Field Lock, More, and Setup while the equipment link is down. Display Settings offers the PKE Monitor Field Lock face, dynamic faces, and swipe navigation.
- **Music → Track List** opens Track Library. Track Tools includes playlist and profile controls, with edits handled by Catalog Editor.

The browser simulator has its own layout for practicing and testing failures.

In Track Tools, edit a title, import TXT, CSV, JSON, or M3U/M3U8 text, or
read titles from the GPStar `/config/device` route. On desktop, paste with
Command+V or Control+V. Explicit IDs must be in the range the device reports.
Names read from the device stay in their original track order. Your own
titles take priority. Search by displayed title or track ID. To edit a
playlist, hold its row. Four named profiles keep local titles, favorites, and
playlists separate. The watch uses the endpoint from its Connection settings.
Beta 1 keeps synced titles until reboot. Development builds save them
separately per profile. This still needs a reboot test on hardware.

Music and Stream options require the device to advertise a compatible
command and report the right state. Stream changes also require the device
to report that changes are currently allowed. Before sending a queued
command, the watch checks the route and whether the connection or Field Lock
changed. It reads the OpenAPI route list into a limited area of PSRAM.

The native views use the same face concepts and telemetry, with their own LVGL layouts. Test the actual watch for display, touch, and hardware compatibility. File pickers and some setup tools are browser-only.

## Native desktop live equipment testing

Use the **local ProtonLink bridge** when you want the Mac simulator to reach
your real rig. Plain `./ProtonLinkDesktop` always starts in simulation.
You do not need to run a separate read-only session before opting in to live
commands.

Connect the Mac to the Attenuator's Wi-Fi. In a Terminal inside the ProtonLink source checkout start the bridge **with command support**:

```sh
python3 scripts/live_bridge.py --host DEVICE.local --enable-commands
```

Replace DEVICE.local with your actual Attenuator hostname or use its IP address with --host. The bridge resolves the hostname for each request; the default example is 192.168.1.2. The `.local` hostname is **not** your Wi-Fi SSID; the Mac must already be connected to a network that can reach the Attenuator. In a second Terminal, from the directory containing the native Mac executable:

```sh
./ProtonLinkDesktop --live-control
```

The window title shows **LIVE GPSTAR CONTROL**. macOS may report **No
Internet Connection** on the pack's private network; this is expected. The
Mac app uses the Python bridge, not the watch's Connection screen. It does not
store the equipment password. To see status without sending commands, run the
app with `--live` and start the bridge without `--enable-commands`.
Both use port 8080 on `127.0.0.1` by default. If it is occupied, add
`--port 8081` to the bridge and `--bridge-port 8081` to the app.

Status checks run every two seconds. When status is missing or stale, the app
blocks commands. Field Lock, the same equipment checks as on the watch, and
the bridge's `--enable-commands` flag still apply. **START**, **STOP**, and
**VENT** require their one-second holds. The app checks each reported volume
change before requesting the next step. After any uncertain or acknowledged
result, check the pack before trying again. Optional controls require the
advertised route and the right equipment state. The desktop controller is for
testing; do not rely on it as a safety device.

The live transport uses libcurl and the local Python bridge. A regular desktop run remains fully simulated; its 0–3 scenario keys are ignored in live mode.

## Native macOS simulator

The Mac simulator uses the same watch UI and controls as the ESP32. It opens
a 410 × 502 window using LVGL 9.5 and SDL2. It starts with simulated status
unless you explicitly select live mode. Find the matching Apple Silicon
(arm64) or Intel (x86_64) build in the successful **Native desktop simulator**
GitHub Actions run. Unzip both layers if needed, then open Terminal in the
extracted folder:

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

This test limits the graphics library to 2 MiB to catch changes that use
more memory than expected. It does not represent all watch memory or the
memory used by the display hardware. The smoke test checks hold gestures,
whether controls lock when the link drops, and simulated status. Test touch
and networking separately on the watch. Watch startup logs report internal RAM and PSRAM free, largest free block and historical minimum free at display/UI/network initialization. Confirm actual memory budgets on hardware.

### Beta follow-up: reconnection and track cache

The watch can restore control after a fresh reply from GPStar if Field Lock
is already off and neither connection tool is open. It does not replay
requests that were interrupted by a lost link. The watch saves synced titles
separately per pack profile; locally edited titles still take priority.
A failed import keeps the previous list, and the watch reports failed writes
to flash. The Mac simulator keeps those settings in memory only. Test a
same-layout update on the watch to check whether saved settings and titles
survive. Do not assume an update with a changed layout keeps them.

### Watch power readings

Open **More → Power** for the watch’s own battery and USB status, separate
from the prop battery shown under **Sensors**. No cell reports **No battery**;
a failed gauge or an ADC channel the board has not enabled reports
**Unavailable**. The charger row distinguishes active phases, charge done,
idle, and discharging. Voltage and PMIC die temperature only show when the
corresponding ADC channels are already enabled and the sample is valid.
System temperature is **Not measured**. ProtonLink does not enable ADC
channels or write charger or power-rail settings to make those readings appear.

Real battery, USB and charge transitions remain part of the physical watch
verification in [#35](https://github.com/RStevens-dev/ProtonLink/issues/35).
