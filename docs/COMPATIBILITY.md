# GPStar compatibility

The reference rig is **GPStar I (Gen 1)** with a non-motion Neutrona wand and a Wi-Fi Attenuator. Its captured status reports **Super Hero** mode. The exact pack and wand board revisions and firmware releases remain unknown. The reference Attenuator returned build `V6_20260714071426`, device protocol `60607` and audio version `111` during physical Beta 1 testing. The movie year on the display is the selected era. [Reference status capture](../tests/fixtures/legacy-gen1-status.json)

| Feature | Gen 1 implementation and evidence |
| --- | --- |
| Field Lock and telemetry | The reference capture includes pack and wand power, firing, cable, lid, temperature, track and three volume levels. The watch polls directly, the browser and Mac live clients poll through the bridge, and the browser can also receive WebSocket updates. |
| Pack power and manual vent | START, STOP and VENT are implemented with hold confirmation and state checks. Vent requires the pack to be on. Physical vent confirmation on the reference rig is pending. |
| Audio mixer | System Output adjusts master volume. Discharge Effects adjusts the **sound effects volume**. Auxiliary Audio adjusts music volume. Live faders request steps and check the reported level. |
| Music and library | Start/stop, pause/resume, previous/next and track selection are implemented. The reference rig reports tracks 500–514. Other rigs supply their own range. Playback behavior still needs verification per firmware build. |
| Stream selection | The reference rig allows stream selection with the pack powered on. ProtonLink checks that telemetry reports stream changes allowed and that the connected device advertises the requested mode before enabling its control. |
| Movie era | Shown in Pack Info. Live year selection still depends on a supported route and the required pack state. |
| Smoke and vibration | Dedicated toggles are unavailable on this rig. Manual Vent is a separate command. |
| Equipment settings | Available pack, wand and smoke preferences can be read. The browser illustrates reported pack/wand status and does not offer speculative accessory controls or LED hardware configuration. Persistent equipment configuration is outside ProtonLink. |
| Native watch | Flashable LVGL firmware targets the Waveshare 2.06. The beta build enables supported commands after Field Lock unlock and live capability checks. Beta 1 field testing confirmed track sync after correcting the list and command rearming after cycling Field Lock. Automatic rearming and reboot persistence are in development source and still need hardware verification. No public Beta 2 is assumed; see [release status](RELEASE_STATUS.md). |
| GPStar II motion | Outside current live support. |

### Supporting a later revision

The current GPStar Attenuator source exposes `GET /status`, `GET /config/device` and `GET /openapi.json`, as well as the legacy pack, volume-step and music routes. Use the installed Attenuator's reported capabilities to enable optional controls. [Upstream Attenuator routes](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h)

Record the **pack and wand board revisions**, their firmware releases and the **Attenuator build** separately. Capture sanitized status, preferences and advertised API paths. Compare missing fields, units and types with the Gen 1 fixture. Test supported live operations with the existing Field Lock, fresh-telemetry and capability checks in place; there is no separate read-only rollout requirement. Keep hardware claims specific to that rig and firmware.

For a changed command, check its HTTP method, route, required pack state and reported outcome. Update the bridge allowlist, command mapping and UI availability together. Live era selection requires confirmed ESP32 pack preferences and an advertised year-specific route. Streams are checked individually; smoke and vibration each require both on and off routes. Add a fixture for the revision, run both profiles through the tests, then verify each new control on hardware before marking it confirmed. [API reference](API.md) · [Bridge](../scripts/live_bridge.py) · [Command mapping](../simulator/commands.js)


See also [GPStar hardware capability audit](GPSTAR_HARDWARE_CAPABILITIES.md). Treat untested capabilities as implemented or unknown, not hardware verified.


Use the [rig test report form](https://github.com/RStevens-dev/ProtonLink/issues/new?template=rig-verification.yml) to contribute a tested combination. Until this form is promoted to the default branch, use [the physical bench tracker](https://github.com/RStevens-dev/ProtonLink/issues/35).
