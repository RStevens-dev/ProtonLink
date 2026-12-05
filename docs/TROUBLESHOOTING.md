# Troubleshooting

| What you see | What to try |
| --- | --- |
| Wi-Fi is connected but pack status is missing | On a phone or computer on the same network, open the GPStar web page and confirm that it shows current pack status. Check the watch's **Status URL** and that the Attenuator is synchronized with the pack. If your phone leaves the private network because it has no internet, turn off automatic network switching for the test. |
| Weak signal or frequent drops | Test with the antenna clear of metal, batteries, and wiring. On the reference rig, opening the aluminum enclosure and moving the antenna improved signal from about −95 dBm to the −40s. That was one setup, not a range guarantee. |
| **LINKED** becomes **READ ONLY** after reconnect | In Beta 1, engage Field Lock again, wait for fresh status, then unlock. Development builds can re-enable controls after fresh status returns when the watch is already unlocked and connection tools are closed. They do not resend interrupted commands. |
| An optional control is disabled | Check Field Lock, status freshness, and whether the connected GPStar device advertises that feature. Some controls also require a particular pack state. See [compatibility](COMPATIBILITY.md); do not bypass the checks. |
| Track sync is unavailable | Check that GPStar sends a nonempty `songList` and reports the corresponding `musicStart` and `musicEnd`. Keep the list within that range. See [track titles](TRACK_LIBRARY.md). |
| Synced titles vanish after restart | Beta 1 keeps them in memory only. Development builds save them per watch library profile, but physical reboot testing is still pending. |
| The browser can't reach the local bridge | Open the local simulator at `127.0.0.1`, not the GitHub Pages demo. Match the port shown in the terminal and confirm your computer is on the GPStar device's network. See [live integration](LIVE_INTEGRATION.md). |
| The Watch ZIP fails its checksum | Stop before flashing. Re-download both the Watch ZIP and `SHA256SUMS.txt` from the same release. |

## Report a problem

If your browser build offers **Download shareable diagnostics**, review the file before attaching it. You can also query the GPStar device from a computer on the same network:

```sh
curl -sS --max-time 15 http://192.168.1.2/status
curl -sS --max-time 15 http://192.168.1.2/config/device
```

Use your GPStar device's real address. Remove credentials, hostnames, network names, and anything private before sharing output. Never attach a raw watch backup. Include the ProtonLink version, pack and wand generations, Attenuator build and protocol, signal strength (RSSI), and steps to reproduce. Check [release status](RELEASE_STATUS.md) before comparing behavior between builds.
