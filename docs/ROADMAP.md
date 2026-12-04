# ProtonLink 2.0 release roadmap

The target is a reliable, local-first GPStar controller with the approved
industrial Beta 1 interface. See [release status](RELEASE_STATUS.md) for the
difference between the published beta and development source.

| Track | Current state and exit criteria |
| --- | --- |
| Watch reliability | Rearm and track retention fixes are integrated in source. Pass the physical checklist below without losing settings or replaying work. |
| GPStar compatibility | Legacy Gen 1 capture and pinned v6.2.2 API checks are in CI. Record exact rig revisions and do not generalize results to untested equipment. |
| Firmware and browser | Keep the existing command guards and shared visual assets. Check display/touch, offline and reconnect behavior, and native-only vs browser-only UI. Track outstanding parity rather than adding a second renderer. |
| Installation and distribution | Verify watch and both Mac packages, upgrade and recovery steps, and checksums. Version-qualified notes must identify tested and untested features. |
| Project readiness | Resolve licensing and asset attribution with the owner. Keep `main` for releases and `dev` for integration; retain verified historical tags. |

Do not enable unsupported controls, replay interrupted requests, or add a
cloud-account requirement. Keep the current [documentation index](README.md)
up to date. The [historical roadmap](archive/ROADMAP_PRE_2.0.md) is retained.

## Hardware acceptance checklist

Before the session, record the exact ProtonLink build and checksum, watch
model/revision and touch controller, pack and wand revisions and firmware,
Attenuator build/device protocol/audio version, and RSSI. Mark each result
**pass**, **fail**, or **not run** with the observed behavior. Keep network
credentials and raw backups private.

- [ ] Cold boot begins in Field Lock; status can be read but no command is issued while locked.
- [ ] Unlock only after fresh telemetry; verify the supported controls against subsequent status.
- [ ] While unlocked, disconnect and reconnect. Confirm rearm requires fresh status and that no in-flight command is replayed.
- [ ] Reconnect while locked. Confirm it stays locked and no command is sent.
- [ ] Sync titles, apply a local override, and use two profiles. Reboot without erasing NVS; verify synced names, override precedence, and profile isolation.
- [ ] Check offline UI, touch targets, alert legibility, and connection setup on the physical display.
- [ ] Verify a settings-preserving upgrade and record the recovery path. Do not count a simulator test as a bench result.

Use the [firmware guide](../firmware/README.md) to select the matching build
and the [compatibility matrix](COMPATIBILITY.md) to record coverage.
