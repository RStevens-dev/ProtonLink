# GPStar I vs GPStar II: capabilities and display locks

ProtonLink is a controller for the equipment, not replacement firmware for the
pack. Updating an Attenuator does not turn a GPStar I pack into a GPStar II.

This page explains what we can infer from GPStar's source. It is not a
hardware test report. See [compatibility](COMPATIBILITY.md) and
[release status](RELEASE_STATUS.md) for the observed results.

## Hardware identification (authoritative)

- **Pack:** Refresh with `GET /settings/pack`, then read `GET /config/pack`.
  Classify the pack only when `prefsAvailable: true` and `esp32Pack` is a
  boolean. `false` identifies GPStar I (ATmega); `true` identifies GPStar II (ESP32).
- **Wand:** Refresh with `GET /settings/wand`, then read `GET /config/wand`.
  Require `prefsAvailable: true` and a boolean `esp32Wand`. Don't assume the
  wand matches the pack generation.
- **Unknown:** Leave the generation unknown when preferences are stale,
  missing, or incomplete. The Attenuator's firmware, Wi-Fi, hostname,
  `/status`, and `/openapi.json` are not pack or wand IDs.

A newer Attenuator does not add built-in Wi-Fi to a GPStar I wand.

## Control matrix

| Feature | GPStar I pack | GPStar II pack | ProtonLink checks |
| --- | --- | --- | --- |
| START, STOP, manual VENT | Compatible Attenuator | Compatible Attenuator | Field Lock off, fresh status, valid pack state |
| Music, track select, three volume channels | When reported | When reported | Fresh music and volume data; check status after the reply |
| Mute, repeat, shuffle | Firmware-dependent | Firmware-dependent | Advertised route(s) and matching status fields |
| Movie era (1984, 1989, 2021, 2024) | Not GPStar II-only | When reported | Pack and wand idle, no ramping or lockout, era route advertised |
| Stream selection | Depends on the wand and mode | Depends on the wand and mode | `canChangeStream: true`, compatible mode, allowed stream and advertised route |
| Smoke, vibration, cyclotron direction | Hardware- and firmware-dependent | Hardware- and firmware-dependent | Both routes for the setting, the matching status field, and a safe pack state |
| Built-in pack Wi-Fi and over-Wi-Fi firmware updates | Not available | GPStar II hardware feature | Not ProtonLink commands |
| Battery, temperature, wand current | When reported | When reported | Display only; absent readings stay unknown |
| Saving EEPROM settings or configuring individual LEDs | Not exposed | Not exposed | Not ProtonLink commands |

`getPackConfig()` in upstream `Webhandler.h` defines the `esp32Pack` flag.
The era handlers check pack state, not the hardware flag. The `streamModes`
array in `/config/device` lists the modes enabled on the wand.

## Guard order (do not bypass)

1. Require a connection, unlocked Field Lock, and valid, fresh `/status`.
2. Identify pack hardware before enabling optional pack-side controls.
3. Check that the needed `PUT` routes are advertised in `/openapi.json`.
4. For stream options, also check `/config/device.streamModes`.
5. Check the required status fields. Honor idle, ramping, temperature and
   lockout requirements for the selected action. Stream changes require
   `canChangeStream: true`.
6. Check status again before sending the command, and use later status to
   verify the result rather than relying on an acknowledgement.

### Display behavior

The Mac simulator and native watch can show a disabled option with a reason:
`[NO API]`, `[PACK UNKNOWN]`, `[PACK BUSY]`, `[MUST BE IDLE]`,
`[STREAM LOCK]`, `[MODE LOCK]`, or `[ALREADY SET]`. Disabled buttons do
not send requests.

Native diagnostics list pack and wand hardware separately, including whether
each has built-in Wi-Fi. On GPStar I, `LOCK: GPStar II` applies to built-in
Wi-Fi, not to control via an external Attenuator. ProtonLink does not change
GPStar Wi-Fi settings or flash GPStar firmware. The browser bench has its own UI
and does not prove native behavior.

## Validation scenarios

| Try this | Expect this |
| --- | --- |
| GPStar I plus recent Attenuator | `esp32Pack: false`. Era can be available while idle. Advertised optional routes remain visible; unsupported modes remain disabled. |
| GPStar II | `esp32Pack: true`. Shared routes follow the same state checks. |
| Hardware not identified | No optional pack writes; native UI shows `PACK UNKNOWN`. |
| Attenuator doesn't return OpenAPI | Optional controls show `NO API`. |
| Route is advertised but absent from `streamModes` | Native UI shows `NO API` for that stream. |
| `canChangeStream: false` | Stream options stay locked, even if their routes exist. |
| Lose the link during a command | No automatic retry or optimistic success. |

Check the actual GPStar I and GPStar II rigs before marking any scenario as
hardware-verified.

## Upstream source references

- [Attenuator handlers](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webhandler.h)
- [Attenuator routes](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h)
- [GPStar II pack board](https://gpstartechnologies.github.io/GPStar-Core-Source/PACK_2_PCB/)
