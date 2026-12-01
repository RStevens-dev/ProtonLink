# ProtonLink native watch — hardware bring-up

Target: Waveshare ESP32-S3-Touch-AMOLED-2.06 with a 410 × 502 QSPI AMOLED and 8 MB octal PSRAM. The Waveshare BSP v2 initializes the panel and touch. BSP 2.0.1 probes CST820B- and FT5x06-compatible touch controllers. Record the detected controller from the boot log when validating a board revision. ESP-IDF Component Manager installs it and LVGL 9.5.0. The vendor lists 32 MB flash and configures its LVGL demo for 16 MB. ProtonLink uses the same 16 MB flash setting and reserves space for a 4 MiB factory app and four local track-library profiles.

## Build / flash

Install [ESP-IDF 5.4.3](https://docs.espressif.com/projects/esp-idf/en/v5.4.3/esp32s3/get-started/index.html), matching CI, and activate its environment. Connect the watch over USB with a data cable.

```sh
cd firmware
idf.py set-target esp32s3
idf.py build
idf.py -p YOUR_PORT flash monitor
```

Replace `YOUR_PORT` with the watch's USB serial port. Use **Ctrl+]** to leave the monitor. If upgrading from an earlier ProtonLink build, keep a flash backup first. The new partition table moves the app start, so use the full `idf.py flash` command to update the bootloader, partition table and app together.

The [Native watch build workflow](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml) also publishes `protonlink-watch-build` for successful builds. The archive includes the app, bootloader, partition table and `flasher_args.json` with flash addresses.

Expected: native Industrial Control panel with three draggable volume sliders, music transport, pack controls and Field Lock. Without Wi-Fi the meters are unknown and commands disabled.

## Direct telemetry

From Field Lock, tap **Connection**. Your reference rig defaults to Wi-Fi SSID `ProtonPack_Ryan` and status URL `http://protonpack_ryan.local/status`. These are intentionally different: the first is the Wi-Fi network name, and the second is the mDNS hostname used for HTTP requests. The `.local` hostname follows DHCP address changes. The status URL is editable if another firmware advertises a different hostname. Enter the actual Attenuator Wi-Fi password, or leave it blank for an open network. Tap **Save & Restart** to store the settings on the watch and reconnect. Existing passwords stay hidden and must be re-entered when saving a secured network. In **live desktop mode**, the Mac's Wi-Fi is managed by macOS and the connection comes from the local bridge; the watch's Connection setup does not change desktop connectivity. In simulator mode, this screen uses in-memory settings and simulated telemetry.

The **ProtonLink connection** menu in `idf.py menuconfig` supplies defaults before on-watch settings have been saved. The default SSID is `ProtonPack_Ryan`, but the password is blank; change the defaults if your network differs. Existing saved settings take precedence. The firmware polls every two seconds and expires stale readings. The default build uses read-only telemetry over HTTP.

## GPStar Core 6.2.x capability-aware features

**Pack Info → Live Sensors** displays battery voltage, pack temperature
(Celsius/Fahrenheit), wand current, crossed-stream state, lockout state,
and whether firmware currently permits changing the stream. Missing values
are displayed as **Unknown** instead of an assumed zero or a safe state.
The **API Controls** count reports the optional PUT controls advertised
by the currently connected device.

The Effects, Movie Era, and Stream Mode pages check both the
reported OpenAPI routes and the current equipment status. Every optional
control stays visible and is disabled with a reason when unavailable
(`NO API`, `PACK UNKNOWN`, `PACK BUSY`, `STREAM LOCK`, etc.).
This includes smoke, vibration and direction when their requirements
are missing. A stream route in OpenAPI does **not** override
`canChangeStream: false`, nor a mode disabled in `/config/device.streamModes`.

Both generations have shared movie-era routes. The native desktop and watch
query `/settings/pack` and `/config/pack`, requiring fresh
`prefsAvailable: true` and a boolean `esp32Pack` to classify GPStar I
versus GPStar II; missing information leaves pack-side optional commands
locked. GPStar I has no built-in pack Wi-Fi, but can use an external
Attenuator. See [hardware capability matrix](../docs/GPSTAR_HARDWARE_CAPABILITIES.md)
for the generation comparison and test cases.

These capabilities are **not automatically hardware-verified** merely
because the tests pass. Validate each newly available PUT command on the
actual rig, starting with benign settings, and keep the one-second hold
confirmation for power and vent commands.

## Experimental control (disabled by default)

Enable **Enable experimental GPStar control** in menuconfig only on a controlled test rig. From Field Lock, hold the display for two seconds, release, then swipe left within five seconds. Hold the four cyclotron lights for 1.5 seconds to lock; tap them to toggle PKE Monitor. Hold START, STOP or VENT for one second to request a pack action. Drag a volume slider to the desired level and release. The target stays visible while the watch adjusts after 600 ms without another adjustment. The watch shows the reported level again when adjustment finishes or stops. The network task uses legacy volume step routes for all three channels, checking fresh reported volume after each successful HTTP request. It stops at the target, on overshoot, no observed progress, lock/link loss, rejection, or after 100 confirmed steps; the displayed value returns to reported telemetry. Only one request is active at a time. Music transport uses legacy routes. Commands run through a one-entry queue, fresh status check, and lock epoch; the next status sample is the authoritative display. A request already sent cannot be recalled. No automatic retries. The watch distinguishes a blocked request, a transport outcome it could not determine, HTTP rejection, acknowledgement, and a change observed in the next status sample. Hardware verification is pending. Do not enable experimental control for field use.

## Merge gates and next steps

- Flash the actual Waveshare board and record its revision, detected touch controller, cold boot, host reboot, edge touch and Field Lock swipe results.
- Verify direct read-only status and reconnect on hardware; verify setup, saved settings and reconnect after reboot.
- Verify the native Industrial Control layout and touch gestures; verify command outcomes and test every supported command on GPStar V1.
- Integrate battery/charging, dimming, sleep/wake and OTA only after board validation.
- Record the installed pack, wand and Attenuator versions and verify each supported control against the resulting telemetry. Capture internal RAM and PSRAM during reconnect and track sync, then measure battery draw before tuning dimming or sleep.

Reference: https://github.com/waveshareteam/ESP32-S3-Touch-AMOLED-2.06/tree/main/examples/esp-idf/02_lvgl_demo_v9

## Visual parity
The native Industrial Control panel follows `simulator/quick.js` and the `.quick-*` styles in `simulator/index.html`. Disabled controls use a grayscale filter that keeps the underlying luminance and gradients. START, STOP, and VENT retain their one-second hold and progress meters. Field Lock keeps the two-second hold, release, and swipe sequence.

The browser watch follows the native startup lock, hold timing, six-second telemetry expiry, and pack transition guards. Its simulated vent recovers after four seconds, matching the native desktop mock. The browser watch faders use guarded incremental writes for all three channels. The browser bench still offers reference routes and simulated faults separately from the watch controls.

The status bar opens COMMAND with Pack Info, Music, Mixer, Diagnostics, and Settings. Pack Info includes a guarded Manual Vent and a telemetry-based Startup Check. Music and Quick Control share a paginated track library with current-track favorites and selection by reported track ID. The three-channel mixer and four audio presets use the existing guarded volume queue. Settings offers main-screen selection, reduced motion, and Quick Control module ordering and visibility.

Display Settings provides all eleven browser face variants using native LVGL drawing, plus optional automatic alarm, vent, and firing faces, PKE contact labels, reduced motion, marquee colors, and swipe navigation. Diagnostics and Music include pack and transport graphics. ESP32 display preferences are stored locally. The desktop simulator keeps settings in memory.

Track Tools can edit the current track title, import TXT, CSV, JSON, and M3U/M3U8 text, or read device titles from `/config/device`. On desktop, paste into the import editor with Command+V or Control+V. Explicit IDs must be within the reported range, and device names retain positional mapping. Local titles take precedence. Search matches the displayed title or track ID. Playlists preserve order and can be edited by holding their row. Four named pack-library profiles group local titles, favorites, and playlists. The Attenuator endpoint comes from the watch connection settings. The ESP32 saves local metadata when flash storage permits. Synced titles are cached for the session.

Music and Effects options use reported OpenAPI PUT routes and current compatible telemetry. The watch reads OpenAPI into a bounded PSRAM buffer and checks the device’s reported stream modes when present. Optional controls remain unavailable when the equipment lacks those routes or the relevant state. Era changes additionally require a reported modern pack with the pack and wand idle. Stream changes require an explicit telemetry window. The command queue rechecks the route and lock epoch before dispatch.

The native views use the same face concepts and telemetry, with independent LVGL layouts. Physical display and touch validation, hardware capability testing, and browser-only file pickers and configuration tools remain separate.

## Native desktop live equipment testing

The native Mac executable can now connect to the **local ProtonLink bridge** and send real GPStar commands. This is opt-in. The existing plain `./ProtonLinkDesktop` command still uses simulated telemetry and never reaches hardware.

Connect the Mac to the Attenuator's Wi-Fi. In a Terminal inside the ProtonLink source checkout start the bridge **with command support**:

```sh
python3 scripts/live_bridge.py --enable-commands
```

The bridge defaults to `protonpack_ryan.local` and resolves its current private IP for each request, so a DHCP address change does not require editing ProtonLink. If your Attenuator advertises a different `.local` hostname, supply `--host DEVICE.local`. The `.local` hostname is **not** your Wi-Fi SSID; the Mac must already be connected to a network that can reach the Attenuator. In a second Terminal, from the directory containing the native Mac executable:

```sh
./ProtonLinkDesktop --live-control
```

The app shows **LIVE GPSTAR CONTROL** in its window title. On macOS, **No Internet Connection** while joined to `ProtonPack_Ryan` is expected for an isolated pack network. You must still start the Python bridge separately. The watch's Connection screen is not used to connect the live Mac app. For telemetry-only native desktop testing, use `--live` and omit `--enable-commands` on the bridge. The desktop connects only to `127.0.0.1` and port `8080` by default; use `--bridge-port 8081` with a bridge started with `--port 8081` if port 8080 is occupied. It does not connect directly to the Attenuator and does not store the equipment password. The `Connection` screen is used by the physical watch, not by this native desktop bridge mode.

Live telemetry polls every two seconds; lost or stale telemetry locks the controls. Commands require the Field Lock unlock gesture, the existing command eligibility checks, a new fresh status check before submission and a bridge started with `--enable-commands`. START, STOP and VENT still require their one-second holds. Volume requests advance only after checking each reported step; no blind retries are made. Explicitly check the pack after any unknown or merely acknowledged outcome. Optional controls are enabled only when advertised in OpenAPI and permitted by telemetry; unavailable routes remain disabled. The desktop remains a development controller, not a field-ready safety device.

The live transport uses libcurl and the local Python bridge. A regular desktop run remains fully simulated; its 0–3 scenario keys are ignored in live mode.

## Native macOS simulator

The desktop target compiles the same watch UI and control sources as the ESP32, using LVGL 9.5 and SDL2 in a 410 × 502 window with simulated telemetry. It never connects to equipment. Download the appropriate Apple Silicon (arm64) or Intel (x86_64) artifact from the Native desktop simulator GitHub Actions workflow after it passes. Extract both ZIP layers if necessary, keep the executable in the extracted folder, and run from Terminal:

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

Hold the Field Lock screen for two seconds, release, then swipe left with the mouse within five seconds. Tap the four dots to toggle PKE Monitor; hold them to lock. Drag sliders and release. Press 0 for link loss, 1 for normal link, 2 for firing, 3 for critical/lockout, Escape to quit. Simulated vent lasts four seconds. The desktop does not model network latency or physical display/touch/battery characteristics.

SDL2 is fetched at build time and linked statically. CI tests both the original executable and the signed, extracted ZIP. For a separate bounded LVGL pool test:

```sh
cmake -S firmware/desktop -B build-bounded -DPROTONLINK_BOUNDED_MEMORY=ON
cmake --build build-bounded --parallel
./build-bounded/ProtonLinkDesktop --smoke
```

The 2 MiB pool is a provisional UI regression budget, not a model of total ESP32 memory or DMA requirements. Smoke testing exercises LVGL pointer hold/swipe, link-loss locking and simulated telemetry states and reports LVGL pool usage; it does not replace physical touch and network tests. Watch startup logs report internal RAM and PSRAM free, largest free block and historical minimum free at display/UI/network initialization. Confirm actual memory budgets on hardware.
