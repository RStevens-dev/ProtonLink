# Track library

ProtonLink can show GPStar track titles and let you add your own. Editing titles does not start playback or upload audio.

## Find or change a title

- **Browser:** Open **Tools → Track library**. Paste one title per line, or import TXT (sequential titles), CSV (`id,title`), JSON (an array of ID and title objects), M3U/M3U8 (playlist order), or audio filenames that start with the actual track ID. ProtonLink reads the filename, not the audio. Review the mapping before saving. It rejects duplicate or out-of-range explicit IDs.
- **Watch:** Open **Music → Track List → Track Tools** to change or sync titles. A local title takes precedence over a synchronized one. A failed sync leaves existing titles alone.

## How GPStar titles are matched

GPStar sends the title list as `songList`. The first line maps to `musicStart`; each following line advances one ID through `musicEnd`. Keep blank lines for gaps so later titles stay matched. A missing name shows as a relative **Track N**. The watch reads these names through `/config/device`. See [GPStar's title mapping code](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/assets/index.js).

## Where names are saved

| Where you use ProtonLink | What happens |
| --- | --- |
| Browser simulator | Saves names for the same browser and origin. Export JSON to move the effective title mapping; it does not sync across devices. Browser editing is disabled during live use. |
| Beta 1 watch | Keeps synchronized device titles for the current session only. |
| Development watch | Saves synced titles separately for each local library profile. Physical reboot verification is still pending. A library profile does not change which GPStar device the watch controls. |
| Native Mac simulator | The mock implementation keeps the profile data in memory. |

Browser file import differs from the watch's text import. To move local titles, favorites, playlists, and watch-face settings between compatible watches, see [settings-only USB transfer](BROWSER_FLASHER.md#move-settings-to-another-watch). For bench evidence and the remaining checks, see [release status](RELEASE_STATUS.md) and the [hardware checklist](ROADMAP.md#hardware-acceptance-checklist).
