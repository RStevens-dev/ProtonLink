# Release status and verification

This is the **December 4, 2026** verification snapshot. Check [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases) for newer downloads.

| What you're looking at | What to expect |
| --- | --- |
| [2.0 Beta 1](https://github.com/RStevens-dev/ProtonLink/releases/tag/v2.0.0-beta.1) | The public prerelease at the time of this snapshot. It includes the Waveshare watch ZIP, separate Apple Silicon and Intel ZIPs, and `SHA256SUMS.txt`. After reconnecting, the watch may need a Field Lock cycle to restore commands. Synced track titles do not survive a reboot. |
| [Source snapshot `5ae444b`](https://github.com/RStevens-dev/ProtonLink/tree/5ae444b736b96edd84238f5a8761248162322497) | Adds automatic rearming when the watch is already unlocked, has fresh status, and is outside connection tools. It never resends interrupted commands. It also adds storage for synced titles per profile. Browser, Mac, and watch CI passed; this snapshot was not a public Beta 2 release. |
| [Verified CI watch artifact](https://github.com/RStevens-dev/ProtonLink/actions/runs/47263135872#artifacts) | The archive checksum and flash-image manifest were checked. This temporary artifact may require GitHub sign-in. It is not a public release or a hardware test. |
| Stable release | Not published at the time of this snapshot. Physical validation, upgrade and recovery testing remain open in [#35](https://github.com/RStevens-dev/ProtonLink/issues/35). The owner chose not to apply a project license. |

The [Gen 1 fixture](../tests/fixtures/legacy-gen1-status.json) is a physical capture. The [GPStar Core v6.2.2 fixture](../tests/fixtures/gpstar-v6.2.2-status.json) exercises the pinned upstream API; it does not represent another tested rig. The Attenuator version does not identify the pack or wand board generation.

If you're testing on hardware, use the [bench checklist](ROADMAP.md#hardware-acceptance-checklist) and record the exact build and rig. For packaging and release checks, see [deployment](DEPLOYMENT.md).

For Beta 2, see its [release notes](releases/v2.0.0-beta.2.md) and look for the download under [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases). The release notes are not proof a build has been published.
