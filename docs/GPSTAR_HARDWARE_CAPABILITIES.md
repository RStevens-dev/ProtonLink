# GPStar I vs GPStar II: capabilities and display locks

ProtonLink is an external controller, not firmware for a GPStar pack. A recent
Attenuator firmware version does **not** make an original GPStar I pack into
GPStar II hardware.

This is a source-derived capability matrix, not a physical certification. See [compatibility](COMPATIBILITY.md) and [release status](RELEASE_STATUS.md) for observed evidence.

## Hardware identification (authoritative)

- `GET /config/pack`, after `GET /settings/pack` asks the Attenuator to refresh preferences
- Only `prefsAvailable: true` **and** a boolean `esp32Pack` identify the pack
- `esp32Pack: false` = **GPStar I (ATmega-based)**; `true` = **GPStar II (ESP32-based)**
- Missing/stale preferences = **Unknown**, never silently treated as either generation
- The Attenuator version, its own Wi-Fi support, hostname, `/status`, and
  `/openapi.json` do **not** identify the connected pack hardware
- The wand has its own `esp32Wand` value in `/config/wand`. Require
  `prefsAvailable:true` and boolean `esp32Wand` to classify it. GPStar I
  wands do **not** gain built-in Wi-Fi from a newer Attenuator.
  Do not infer wand generation from pack generation

## Control matrix

| Feature | GPStar I pack | GPStar II pack | ProtonLink condition |
| --- | --- | --- | --- |
| START / STOP / manual VENT | Available through compatible Attenuator | Available through compatible Attenuator | Fresh status, Field Lock, pack-state guard |
| Music transport, track select, 3-channel volume | Available when reported | Available when reported | Valid music/volume telemetry; observe acknowledgements |
| Mute, repeat, shuffle | Firmware/API-dependent | Firmware/API-dependent | OpenAPI route(s) and telemetry required |
| Movie era (1984/1989/2021/2024) | **Not GPStar II-only** | Supported when reported | Both pack and wand idle, no ramping/lockout; route advertised |
| Stream selection | Depends on wand/mode and reported device options | Depends on wand/mode and reported device options | Live `canChangeStream: true`, compatible mode, stream allowlist and route |
| Smoke / vibration / cyclotron rotation direction | Requires compatible physical hardware, API and status | Requires compatible physical hardware, API and status | Advertised route pair, telemetry field, safe pack state |
| Built-in pack Wi-Fi and over-Wi-Fi pack firmware updating | **Not present on GPStar I hardware** | GPStar II hardware capability | **Not implemented as a ProtonLink command** |
| Battery, temperature, wand-current displays | When reported | When reported | Read-only; missing fields displayed as Unknown |
| Persisting EEPROM preferences, direct LED hardware settings | Not exposed by ProtonLink | Not exposed by ProtonLink | Remain unavailable in this controller |

The source's `esp32Pack` distinction is verified in
`source/Attenuator/include/Webhandler.h`, `getPackConfig()`.
Shared PUT routes are defined in `Webrouting.h`; the handlers for era
changes check runtime state, **not** `esp32Pack`. The `streamModes` array
from `/config/device` reflects user-enabled wand modes.

## Guard order (do not bypass)

1. Fresh valid `/status` + unlocked, connected controller
2. For pack-side optional controls: positive GPStar I/II identification
3. Advertised `PUT` operation(s) from `/openapi.json`
4. `/config/device.streamModes` filter for stream buttons
5. Required status fields present and safe (including idle, no ramping,
   overheat or lockout); stream changes must have `canChangeStream:true`
6. Recheck status before sending. Verify outcome using subsequent telemetry

### Display behavior

Native Mac simulator and ESP32 UI can show optional controls
in a disabled state with a reason
suffix such as `[NO API]`, `[PACK UNKNOWN]`, `[PACK BUSY]`,
`[MUST BE IDLE]`, `[STREAM LOCK]`, `[MODE LOCK]` or `[ALREADY SET]`.
A greyed-out button never sends a request.

The native diagnostics display pack **and wand** classifications
independently, as well as separate Wi-Fi hardware capability fields. For
GPStar I the built-in Wi-Fi capability is marked `LOCK: GPStar II`;
external Attenuator control remains supported. GPStar II has built-in
radio hardware but native Wi-Fi configuration/flashing is outside
ProtonLink's current command surface.

The browser simulator has its own UI and should not be used as evidence that
native hardware controls have been validated.

## Validation scenarios

- GPStar I + current Attenuator: `esp32Pack:false`, era supported while idle,
  advertised optional routes not erased, unsupported modes visibly locked
- GPStar II: `esp32Pack:true`, shared routes follow the same state guards
- Unidentified pack: no pack-side optional writes, reason `PACK UNKNOWN`
- Old Attenuator missing OpenAPI: `NO API` for optional controls
- Stream advertised by API but disabled in `streamModes`: `NO API` in native UI
- `canChangeStream:false`: stream controls are locked despite advertised routes
- Link lost during a command: no automatic retry or optimistic UI success
- Physical tests: confirm responses from the actual GPStar I and GPStar II
  hardware before declaring the matrix hardware-verified

## Upstream source references

- https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webhandler.h
- https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h
- https://gpstartechnologies.github.io/GPStar-Core-Source/PACK_2_PCB/
