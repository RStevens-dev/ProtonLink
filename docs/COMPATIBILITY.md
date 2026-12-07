# GPStar compatibility

The owner reported a [ProtonLink Beta 2 bench pass](https://github.com/RStevens-dev/ProtonLink/issues/35#issuecomment-7440617844) for the applicable checks on the **GPStar I reference rig**, running GPStar firmware **6.2.2**. This does not confirm GPStar II, a separate original Wireless Adapter setup, or the hosted installer.

An [earlier Beta 1 status capture](../tests/fixtures/legacy-gen1-status.json) records a non-motion Neutrona wand, a Wi-Fi Attenuator build `V6_20260714071426` (device protocol `60607`, audio version `111`), and **Super Hero** mode. Those build details weren't recorded for the Beta 2 test. The movie year on the watch is the pack's selected era, not a firmware version.

## What works on the reference rig?

| Feature | What we know |
| --- | --- |
| Pack and wand status | The capture includes power, firing, cable, lid, vent/overheat state, track and three volume levels. The watch reads GPStar directly; the browser and Mac use the local bridge. The browser can also receive WebSocket updates. |
| Measured pack temperature | On current development builds, **Sensors → Pack Temp** is shown only when synchronized preferences identify a GPStar II pack. This is separate from vent/overheat status and the watch's own PMIC temperature. An Attenuator's default 0 °C / 0 °F pair is not a reading. Exact GPStar II hardware validation remains in [#35](https://github.com/RStevens-dev/ProtonLink/issues/35). |
| Pack power and manual vent | **START**, **STOP**, and **VENT** require a hold and valid pack state. **VENT** requires the pack to be on. The Beta 2 bench report does not itemize a manual-vent result. |
| Audio mixer | **System Output** is master volume, **Discharge Effects** is sound-effects volume, and **Auxiliary Audio** is music volume. Live faders apply steps and check the reported level. |
| Music and track titles | Start/stop, pause/resume, previous/next, and track selection are implemented. This rig reports tracks 500–514. Playback behavior needs checking on each firmware version. Track title sync worked on Beta 1 after correcting the list. |
| Streams and movie era | The reference rig allows stream changes while the pack is on. ProtonLink only enables a stream when the rig reports it is allowed and advertises that mode. **Pack Info** shows the current era; changing it requires a supported route and the right pack state. |
| Smoke and vibration | Dedicated toggles are not available on the reference rig. Manual vent is separate. |
| Equipment settings | ProtonLink can read available pack, wand, and smoke preferences. Persistent equipment setup and LED configuration belong in GPStar's own interface. |
| Link recovery and saved titles | Beta 2 adds automatic rearming after fresh status returns and saves synced titles by profile. The owner reported reconnect without replay and settings retention on the reference rig. See [release status](RELEASE_STATUS.md). |
| GPStar II motion | Not supported for live use. Do not treat upstream API or simulator coverage as a GPStar II bench result. |

### Supporting a later revision

Record the **pack and wand board revisions and firmware** separately from the **Attenuator build**. Capture sanitized status, preferences, and advertised API paths. Keep claims specific to the rig and build you tested. For live operations, keep Field Lock, fresh status, and capability checks in place; there is no separate read-only rollout requirement.

The [upstream Attenuator routes](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h) include `GET /status`, `GET /config/device`, and `GET /openapi.json`. Check the installed device's reported routes; do not assume an upstream feature exists on every build.

When enabling a changed command, verify its method, route, required pack state, and result. Update the [bridge](../scripts/live_bridge.py) and [command mapping](../simulator/commands.js) together. Era selection needs confirmed ESP32 pack preferences and an advertised year-specific route. Check streams individually; smoke and vibration require both on and off routes. Compare the new fixture with the original and verify each control on hardware before marking it confirmed. See the [API reference](API.md) and [hardware capability audit](GPSTAR_HARDWARE_CAPABILITIES.md).

Submit a [rig test report](https://github.com/RStevens-dev/ProtonLink/issues/new?template=rig-verification.yml). If the form is not yet on the default branch, use the [physical bench tracker](https://github.com/RStevens-dev/ProtonLink/issues/35).
