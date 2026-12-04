# Track library

GPStar's Attenuator web UI reads `songList` from device preferences and maps each newline to consecutive track IDs starting at `musicStart`. Blank lines preserve positions. ProtonLink mirrors that mapping, bounds IDs to the reported `musicStart`/`musicEnd` range, and falls back to relative Track N. Local overrides take precedence over synchronized names. Missing or invalid metadata does not replace cached names. No playback commands are sent by editing names.

In the browser, open **Tools → Track library**. On the watch open **Music → Track List**, then use **Track Tools** for title editing or sync. Browser file import is local to the bench, not physical-watch storage. Paste one title per line, import TXT (sequential), CSV (id,title), JSON (array of id/title objects), M3U/M3U8 (playlist order), or select audio files with actual numeric ID prefixes; audio content is not read or uploaded. Review the mapping before saving. Explicit IDs are validated, duplicates and out-of-range values rejected. JSON export provides the effective mapping for transfer. Names are escaped before rendering. Browser storage persists per origin, with same-origin tab updates; it does not synchronize across physical devices.

The physical watch reads /config/device through its configured equipment connection. Beta 1 caches synchronized titles only for the session; current main saves synchronized titles independently per pack profile in NVS, with local overrides taking precedence. Flash persistence is awaiting physical verification. The browser stores local names per origin; live title overrides are disabled. The native desktop mock simulates profile storage in memory. Browser file pickers and export are not the same as native watch text import. A failed sync preserves existing titles.

Upstream reference: https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/assets/index.js (getDevicePrefs and updateTrackListing).

See [release status](RELEASE_STATUS.md) and the [physical checklist](ROADMAP.md#hardware-acceptance-checklist) for reboot testing.

The watch profile name identifies a **local library**, not the live Wi-Fi
connection. Switching libraries does not switch the GPStar device or rearm
commands for another pack. To move local titles, favorites, playlists, and the
watch face between compatible watches, use the [settings-only USB transfer](BROWSER_FLASHER.md#move-settings-to-another-watch).
