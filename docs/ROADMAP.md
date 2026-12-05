# ProtonLink 2.0 release roadmap

The goal is a dependable GPStar controller that runs locally and keeps the
approved Beta 1 interface. [Release status](RELEASE_STATUS.md) tells you
what is in the published beta and what is still only on `dev`.

| Area | What to check before release |
| --- | --- |
| Watch reliability | Fresh status is required after reconnect; no interrupted command is replayed. Track titles and local settings survive an update. |
| GPStar compatibility | Record exact rig revisions and firmware. A Gen 1 status capture and the v6.2.2 API tests do not prove that other builds or hardware behave the same way. |
| Firmware and browser | Keep the shared artwork and command checks. Verify touch and layout on the watch and record intentional differences between clients. |
| Installation and distribution | Verify watch and both Mac packages, matching checksums, updates, and recovery. Say which builds and rigs were tested in the release notes. |
| Project ownership | Resolve licensing and asset attribution with the owner. Use `main` for releases and `dev` for integration. Keep the verified recovery tags. |

Do not add a cloud account requirement, enable unsupported controls, or
replay interrupted requests. Keep the [documentation index](README.md)
current. The [pre-2.0 roadmap](archive/ROADMAP_PRE_2.0.md) is historical.

## Self-serve GPStar rollout

[Issue #36](https://github.com/RStevens-dev/ProtonLink/issues/36) tracks the
owner-facing work: make setup easy, then improve field usability and broaden
hardware coverage. Merge on `dev` and close software issues once the relevant
software checks pass. Do not hold up those changes for bench access or
describe an untested rig as verified. Track physical testing separately in
[issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).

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

Record what happened in [issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).
An unchecked item does not block software work on `dev`. Mark each check
**pass**, **fail**, or **not run**, and include what you observed.

Before starting, note the ProtonLink build and checksum, watch model and
revision, touch controller, pack and wand revisions and firmware, and the
Attenuator build, device protocol, audio version, and signal strength
(RSSI). Do not share Wi-Fi credentials or raw backups.

- [ ] Cold boot into Field Lock. Status can be read; no command is sent while locked.
- [ ] Unlock only after fresh status arrives. Confirm supported commands with the next reported status.
- [ ] Disconnect while unlocked. Verify that the watch rearms only after fresh status and does not replay an in-flight command.
- [ ] Disconnect while locked. Verify that reconnecting leaves it locked and sends no command.
- [ ] Sync track titles, add a local override, and use two profiles. Reboot without erasing NVS and check synced titles, override priority, and profile isolation.
- [ ] Check first-run setup, the offline screen, touch targets, Convention Display, and watch battery warnings. Try it outdoors and with gloves.
- [ ] Export and import watch settings over USB, then restart. Check the destination profile and verify that credentials and the other slots did not change.
- [ ] Test GPStar II built-in Wi-Fi and an Attenuator separately. Record boards, firmware, the network path, and what actually worked.
- [ ] Try a settings-preserving upgrade and record how to recover. A simulator pass is not a bench result.

Use the [firmware guide](../firmware/README.md) to choose a build and the
[compatibility matrix](COMPATIBILITY.md) to record your setup.
