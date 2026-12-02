# Troubleshooting

| Symptom | Check |
| --- | --- |
| Wi-Fi connected, equipment unreachable | Confirm the actual /status URL, the network and RSSI. |
| Very weak signal | Test with antenna clear of metal, batteries and wiring. The reference aluminum Attenuator enclosure improved from roughly -95 dBm to the -40s when opened and the antenna repositioned. |
| LINKED becomes READ ONLY | In Beta 1, re-engage Field Lock and unlock while fresh telemetry is available. The next beta adds automatic rearm when Field Lock remains released. |
| Track sync unavailable | Confirm /config/device contains nonempty songList and /status reports the corresponding musicStart/musicEnd. Remove extra lines outside the reported track range. |
| Synced titles disappear after reboot | Beta 1 caches synced titles in RAM. The next beta adds per-profile NVS persistence; physical reboot testing remains pending. |
| Optional control disabled | Check the equipment state and advertised capability; do not bypass guards. |

Read-only diagnostics from a computer joined to the Attenuator's network:

```sh
curl -sS --max-time 15 http://192.168.1.2/status
curl -sS --max-time 15 http://192.168.1.2/config/device
```

Replace the example address with the actual equipment address. Review and remove any credentials, personal hostnames or other private fields before sharing logs. Include ProtonLink release, pack/wand generation, Attenuator build and protocol, RSSI and steps to reproduce in a bug report.
