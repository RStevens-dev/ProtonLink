# Attenuator integration reference

The contract baseline is [GPStar Core v6.2.2 at the pinned commit](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h).
This is a route reference, not a guarantee that every device advertises or
that every ProtonLink client exposes every route. For actual support see
[compatibility](COMPATIBILITY.md) and the [software contract check](DEVELOPMENT.md#gpstar-contract-checks).

## Read-only
- GET /status: equipment status JSON
- GET /config/device: songList, streamModes, buildDate, audioVersion, audioCorrupt, audioOutdated
- GET /settings/pack, /settings/wand, /settings/smoke: ask the gateway to refresh preferences before reading the corresponding GET /config route. Availability varies by firmware.
- GET /openapi.json: available on newer firmware
- Upstream Wi-Fi diagnostics are not exposed by the local bridge. Keep private network fields out of logs.
- WebSocket /ws: state updates, potentially plain text; handle malformed frames, heartbeat, reconnect and polling fallback.

## ProtonLink command candidates (PUT)

| Purpose | Path |
|---|---|
| Pack power | /pack/on, /pack/off |
| Music toggle | /music/startstop |
| Pause toggle | /music/pauseresume |
| Skip | /music/next, /music/prev |
| Select raw track ID | /music/select?track=N |
| Repeat | /music/loop/one, /music/loop/all |
| Shuffle | /music/shuffle/on, /music/shuffle/off |
| Master | /volume/master/set/N, /volume/master/up, /volume/master/down |
| Effects | /volume/effects/up, /volume/effects/down |
| Music volume | /volume/music/up, /volume/music/down |
| Mute | /volume/mute, /volume/unmute |
| Theme | /pack/theme/1984, /1989, /2021, /2024 (same prefix) |
| Stream | /pack/stream/proton, /stasis, /slime, /meson, /spectral, /holiday/halloween, /holiday/christmas, /spectral/custom (same prefix) |
| Smoke | /pack/smoke/on, /pack/smoke/off |
| Vibration | /pack/vibration/on, /pack/vibration/off |
| Rotation | /pack/cyclotron/clockwise, /pack/cyclotron/counterclockwise |
| Vent | /pack/vent |

This list is not a write allowlist by itself: see the bridge and native
command layers. Proprietary hardware operations, some configuration commands,
direct wand firing and remote wand power-level changes are not ProtonLink
features. Persistent EEPROM saves, network changes and resets are outside
this controller.

## Status fields
pack, wand, wandPower, mode, modeID, theme, themeID, switch, power, safety, firing, ramping, crossedStreams, cable, cyclotron, cyclotronLid, temperature, smoke, vibration, direction, lockout, canChangeStream, wandMode, vgMode, musicPlaying, musicPaused, musicLooping, musicShuffled, musicCurrent, musicStart, musicEnd, volMaster, volEffects, volMusic, volMuted. Optional hardware fields include battVoltage, packTempC, packTempF, wandAmps. Do not assume temperature/voltage/current availability. Preserve unknown values and use raw track IDs.

## Transport requirements
Use bounded request timeouts; never retry non-idempotent toggles blindly. A successful HTTP response does not prove equipment state changed. Refresh status, handle rejection, and keep controls disabled until synchronized after reconnect. Serialize commands, reject stale state, validate arguments and enforce lock in the command layer. OpenAPI discovery is read-only. The mock server upstream acknowledges action requests but does not implement all state transitions; ProtonLink's local simulator models a subset explicitly.
