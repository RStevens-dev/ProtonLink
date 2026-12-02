# ProtonLink 2.0 public release roadmap

The current baseline is the tagged 2.0 Beta 1 asset-driven watch interface. The goal is a reliable, approachable local GPStar controller, not a rewrite.

| Phase | Scope | Acceptance |
| --- | --- | --- |
| 1. Stabilize | Integrate Beta 1; validate rearm and track persistence in PR #21 | Green builds and physical lock/reconnect/reboot checklist |
| 2. Repository hygiene | Consolidate to main, tag historical recovery points, review licensing and attribution; simplify CI | No unique work lost; tagged recovery baseline; license chosen by owner |
| 3. Firmware | Extract cohesive screen, transport and storage modules | Same UI and command guards; host tests and native builds pass |
| 4. Simulator | Separate markup, styles and app logic; distinguish public demo and developer bench | Existing behavior and bridge access pass browser tests; later visual parity |
| 5. Documentation | Clear getting started, hardware/compatibility, troubleshooting and contributor guides | Fresh checkout and first-run steps reviewed |
| 6. Sharing | Settings-preserving installation, verified downloads, hardware acceptance | Versioned checksums, release notes and explicit tested/untested capabilities |

Keep the approved visual editor, LVGL, offline defaults and equipment safety gates. Do not enable unsupported GPStar features, replay interrupted commands or require accounts/cloud services. The owner selects the project license. The single-main branch migration has been approved; execution must verify remote recovery tags before deleting audited branch references. The [historical roadmap](archive/ROADMAP_PRE_2.0.md) is retained.

## Hardware acceptance checklist

- [ ] Boot with Field Lock engaged; no writes while locked.
- [ ] Unlock while online and verify supported pack and music controls.
- [ ] Lose and restore equipment connectivity while unlocked; verify automatic rearming only after fresh status, no replay.
- [ ] Restore connectivity while locked; verify no rearm.
- [ ] Sync corrected titles, reboot without erasing NVS, verify titles and manual overrides.
- [ ] Verify profile isolation and offline fallback.
- [ ] Record pack/wand revisions, Attenuator build/protocol, watch firmware tag, RSSI and observations.
