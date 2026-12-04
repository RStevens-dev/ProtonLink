# Release status and verification

Status checked on **2026-12-04**. See [GitHub Releases](https://github.com/RStevens-dev/ProtonLink/releases)
for anything published after this snapshot.

| Baseline | What it means |
| --- | --- |
| [2.0 Beta 1](https://github.com/RStevens-dev/ProtonLink/releases/tag/v2.0.0-beta.1) | Public prerelease. Provides the Waveshare watch ZIP, separate Apple Silicon and Intel Mac ZIPs, and `SHA256SUMS.txt`. After reconnect, the watch can require a Field Lock cycle to rearm. Synchronized device titles are not saved across reboot in this build. |
| [Main snapshot `5ae444b`](https://github.com/RStevens-dev/ProtonLink/tree/5ae444b736b96edd84238f5a8761248162322497) | Includes automatic watch rearm after fresh status when already unlocked and outside connection tools, with no command replay, plus per-profile storage of synchronized track titles. Browser, Mac, and watch CI passed for this snapshot. It is development source, not a published Beta 2. |
| [Verified CI watch artifact](https://github.com/RStevens-dev/ProtonLink/actions/runs/47263135872#artifacts) | The archive digest and flash-image manifest were checked. GitHub sign-in may be required. The artifact is temporary and does not substitute for a release or hardware validation. |
| Stable | Not published. Bench verification, a settings-preserving upgrade and recovery check, and a project license decision are still open. |

**GPStar evidence:** the [Gen 1 fixture](../tests/fixtures/legacy-gen1-status.json)
is a physical capture. The [GPStar Core v6.2.2 fixture](../tests/fixtures/gpstar-v6.2.2-status.json)
represents the pinned upstream API in tests, not another hardware validation.
The Attenuator version is not the pack or wand hardware generation.

For release preparation, see [deployment](DEPLOYMENT.md). For a bench session,
use the [hardware acceptance checklist](ROADMAP.md#hardware-acceptance-checklist).
Report the exact build and rig rather than assuming results apply to every GPStar setup.
