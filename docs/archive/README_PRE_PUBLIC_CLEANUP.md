# ProtonLink

**Archived README.** This describes the project before the public docs
cleanup. Use the [current README](../../README.md) and
[documentation index](../README.md) for setup, tested equipment, and downloads.

The watch targeted the Waveshare ESP32-S3-Touch-AMOLED-2.06 (ESP32-S3R8,
410 × 502 AMOLED) using ESP-IDF, Waveshare's board support package, and
LVGL 9.5. Its Industrial Control screen combined three audio faders, music
controls, and guarded pack switches. The same two-second press on the watch
face unlocked the browser and native simulators.

## Connect the browser to your pack

At the time, the browser controller ran on the Attenuator network using the
local development bridge. The example below enabled supported commands; omitting
`--enable-commands` limited the bridge to telemetry.

```sh
python3 scripts/live_bridge.py --host 192.168.1.2 --enable-commands
```

In the [local simulator](http://127.0.0.1:8080/simulator/), the **Equipment
connection** panel connected to the bridge. After unlocking on the Gen 1
layout, owners could use the three audio faders, music controls, and
**START / STOP / VENT**. Pack switches required a one-second hold and were
only available when the reported state permitted them. Pressing **Ctrl+C**
in the bridge terminal stopped it. For current steps, see
[Connecting to equipment](../LIVE_INTEGRATION.md).

<img src="../images/industrial-control.jpg" width="345" alt="Industrial Control showing three audio faders above the track controls and START, STOP, and VENT">

*The earlier Industrial Control screen in the simulator.*

## GPStar version and compatibility

The reference rig was a GPStar I pack in Super Hero mode with a non-motion
Neutrona Wand and Wi-Fi Attenuator. The exact board revision and installed
firmware for each component had not been recorded. The year on the display
identified the selected movie era, not the firmware. See the
[reference status capture](../../tests/fixtures/legacy-gen1-status.json).

- Field Lock and status: the capture showed pack and wand power, firing,
  cable, lid, temperature, track, and three independent volume channels.
- Music: the reference rig reported raw track IDs 500–514. The faders for
  **System Output**, **Discharge Effects**, and **Auxiliary Audio** controlled
  master, effects, and music volume respectively.
- Pack: start, stop, and manual vent were implemented but the physical vent
  check was still pending. Vent required the pack to be on. Dedicated smoke
  and vibration toggles were not available on the reference rig.
- Stream and era: the reference rig could allow a stream change with pack
  power on. A route, reported capability, and pack state still had to agree.
  GPStar II motion live support was outside this work.

### Supporting a later revision

The older guide asked owners to report pack and wand hardware and firmware
separately from the Attenuator build. It called for checking status data,
available routes, required state, and observed outcomes, then updating the
bridge, command mapping, and UI together. It also recommended adding a
fixture before claiming support. For current expectations, see
[GPStar compatibility](../COMPATIBILITY.md) and the [API reference](../API.md).

## Beta downloads

The project prepared watch firmware and separate Apple Silicon and Intel
Mac builds, with checksums. See [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases)
and [release status](../RELEASE_STATUS.md) for what's actually available.

## Contributing

This snapshot welcomed simulator-only changes and asked hardware testers to
describe the rig, firmware, action, and observed outcome. A green software
check did not count as a physical test. See the current
[contribution guide](../../CONTRIBUTING.md).

## Project guides

- Use the [native guide](../../firmware/README.md), [Field Lock faces](../FIELD_FACES.md),
  and [track library](../TRACK_LIBRARY.md) to learn the watch.
- See [architecture](../ARCHITECTURE.md), [communications](../COMMUNICATIONS.md),
  and the [simulator lab](../LAB.md) for development.
- Use [branding provenance](../BRANDING.md) and the current project README
  for attribution and license information. This historical snapshot did not
  establish a new ProtonLink license.
