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

## Self-serve GPStar rollout

Use [the roadmap tracker](https://github.com/RStevens-dev/ProtonLink/issues/36)
to follow the owner-facing work. Start with setup and distribution, then expand
hardware evidence and field usability. Develop and merge on `dev` without
waiting for physical equipment. Close software issues on appropriate automated,
simulated or manual software checks. Track all physical validation in
[issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35), and keep
unverified hardware claims and release approval separate from software closure.

- [Editable theme downloads and proof sheets](https://github.com/RStevens-dev/ProtonLink/issues/37)
- [Compatibility and first connection](https://github.com/RStevens-dev/ProtonLink/issues/38)
- [Browser install, upgrade and recovery](https://github.com/RStevens-dev/ProtonLink/issues/39)
- [GPStar compatibility matrix and rig report instructions](https://github.com/RStevens-dev/ProtonLink/issues/40)
- [Connection state and capability explanations](https://github.com/RStevens-dev/ProtonLink/issues/41)
- [Shareable diagnostics](https://github.com/RStevens-dev/ProtonLink/issues/42)
- [Convention display, battery and simulated reconnect tests](https://github.com/RStevens-dev/ProtonLink/issues/43)
- [Rig profiles and settings portability](https://github.com/RStevens-dev/ProtonLink/issues/44)
- [Guided simulator walkthroughs](https://github.com/RStevens-dev/ProtonLink/issues/45)
- [Owner release notes, licensing and contributions](https://github.com/RStevens-dev/ProtonLink/issues/46)

## Hardware acceptance checklist

Record physical results in [issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).
An unchecked item here does not block software work on `dev`.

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
- [ ] Check first-run setup, offline UI, touch targets, Convention Display, and watch battery warnings, including outdoor legibility and use with gloves.
- [ ] Test settings-only USB export/import and reboot; verify the destination profile and confirm credentials and other slots are unchanged.
- [ ] Record GPStar II built-in Wi-Fi and Attenuator results separately. Document the exact boards, firmware, network path, and actual supported operations.
- [ ] Verify a settings-preserving upgrade and record the recovery path. Do not count a simulator test as a bench result.

Use the [firmware guide](../firmware/README.md) to select the matching build
and the [compatibility matrix](COMPATIBILITY.md) to record coverage.
