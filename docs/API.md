# Attenuator integration reference

ProtonLink checks its routes against [GPStar Core v6.2.2 at a fixed commit](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h).
This page describes the routes, not what every rig can do. Check
[compatibility](COMPATIBILITY.md) for tested rigs and the
[GPStar contract checks](DEVELOPMENT.md#gpstar-contract-checks) for what CI verifies.

## Read-only

| Request | What it does |
| --- | --- |
| `GET /status` | Returns current equipment status. |
| `GET /config/device` | Reports `songList`, `streamModes`, `buildDate`, `audioVersion`, `audioCorrupt`, and `audioOutdated` when available. |
| `GET /settings/pack`, `GET /settings/wand`, `GET /settings/smoke` | Asks the gateway to refresh the matching preferences before you read `/config/pack`, `/config/wand`, or `/config/smoke`. Support varies by firmware. |
| `GET /openapi.json` | Lists routes on firmware that offers API discovery. |
| WebSocket `/ws` | Sends status updates. The client must handle plain-text frames, malformed data, heartbeat, and reconnects. Keep polling available if the socket drops. |

The local bridge does not expose GPStar Wi-Fi diagnostic routes. Keep private
network data out of logs.

## ProtonLink command candidates (PUT)

| Purpose | Route or route group |
|---|---|
| Pack power | `/pack/on`, `/pack/off` |
| Music toggle | `/music/startstop` |
| Pause toggle | `/music/pauseresume` |
| Next or previous track | `/music/next`, `/music/prev` |
| Select a raw track ID | `/music/select?track=N` |
| Repeat | `/music/loop/one`, `/music/loop/all` |
| Shuffle | `/music/shuffle/on`, `/music/shuffle/off` |
| Master volume | `/volume/master/set/N`, `/volume/master/up`, `/volume/master/down` |
| Effects volume | `/volume/effects/up`, `/volume/effects/down` |
| Music volume | `/volume/music/up`, `/volume/music/down` |
| Mute | `/volume/mute`, `/volume/unmute` |
| Movie era | Under `/pack/theme/`: `1984`, `1989`, `2021`, `2024` |
| Stream | Under `/pack/stream/`: `proton`, `stasis`, `slime`, `meson`, `spectral`, `holiday/halloween`, `holiday/christmas`, `spectral/custom` |
| Smoke | `/pack/smoke/on`, `/pack/smoke/off` |
| Vibration | `/pack/vibration/on`, `/pack/vibration/off` |
| Cyclotron rotation | `/pack/cyclotron/clockwise`, `/pack/cyclotron/counterclockwise` |
| Manual vent | `/pack/vent` |

The bridge and native command code decide which writes are actually allowed.
ProtonLink does not remotely fire the wand, set wand power level, save GPStar
EEPROM preferences, change GPStar network settings, or reset GPStar equipment.

## Status fields

- Pack and wand: `pack`, `wand`, `wandPower`, `mode`, `modeID`, `theme`, `themeID`, `switch`, `power`, `safety`, `firing`, `ramping`, `crossedStreams`, `cable`, `cyclotron`, `cyclotronLid`, `temperature`, `smoke`, `vibration`, `direction`, `lockout`, `canChangeStream`, `wandMode`, `vgMode`.
- Playback and audio: `musicPlaying`, `musicPaused`, `musicLooping`, `musicShuffled`, `musicCurrent`, `musicStart`, `musicEnd`, `volMaster`, `volEffects`, `volMusic`, `volMuted`.
- Optional sensors: `battVoltage`, `packTempC`, `packTempF`, `wandAmps`. A missing value stays unknown. Use raw track IDs, not row numbers.

## Transport requirements

Use timeouts, send one command at a time, validate its arguments, and check
Field Lock, capabilities, equipment state, and fresh telemetry in the command
layer. Do not resend a toggle after a timeout: it may already have taken
effect. An HTTP acknowledgement is not proof the equipment changed. Read
status again to check the result. After reconnecting, wait for valid status
before allowing commands and never replay interrupted work.

Reading OpenAPI does not change the equipment. The upstream mock acknowledges
actions without modeling every state change, and ProtonLink's local simulator
models only a subset. Neither substitutes for a test on the stated rig.
