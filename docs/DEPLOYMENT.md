# GitHub Pages deployment

## Required repository setting

Open https://github.com/RStevens-dev/ProtonLink/settings/pages and select:

- Source: **Deploy from a branch**
- Branch: **main**
- Folder: **/ (root)**

Save the setting. GitHub's native Pages service publishes the branch. The root index redirects to ./simulator/; the simulator imports its JavaScript modules directly from that directory. The root .nojekyll file disables Jekyll processing.

## Regression testing

The existing .github/workflows/pages.yml is now test-only, named Simulator regression tests. It runs on main pushes, pull requests and manual dispatch. It checks the shared regression suite, module syntax, root redirect and local module references. Native branch publishing is independent of this workflow and is not gated by its result. Check tests before merging changes. No custom upload artifact, deployment API, OIDC credential or Pages write permission remains.

## Verify a download

Download the ZIP and `SHA256SUMS.txt` from the same [GitHub release](https://github.com/RStevens-dev/ProtonLink/releases).
Before extracting, run the command appropriate to your system in the download
directory and compare the 64-character hash with the line for that exact file.

| System | Example for the watch ZIP |
| --- | --- |
| macOS | `shasum -a 256 ProtonLink-Watch-ESP32-S3.zip` |
| Linux | `sha256sum ProtonLink-Watch-ESP32-S3.zip` |
| Windows PowerShell | `Get-FileHash -Algorithm SHA256 ProtonLink-Watch-ESP32-S3.zip` |

For a Mac download, substitute the name of the Apple Silicon or Intel ZIP.
If the hashes do not match, do not extract, run, or flash the package.
A checksum detects a mismatch against the published file; it is not a signature.

## Beta release workflow

A tag matching `v2.0.0-beta.*` starts the [beta workflow](../.github/workflows/beta-release.yml)
and can publish a GitHub **prerelease** once the watch, Mac and simulator checks
pass. Do not use a release tag for a test run. Review the generated notes,
archive contents and checksum file before sharing a prerelease. The Mac
packages are ad-hoc signed, not notarized. See [release status](RELEASE_STATUS.md)
and the [hardware checklist](ROADMAP.md#hardware-acceptance-checklist);
green CI does not clear physical release gates.

## Rationale

Several November 26, 2026 runs passed tests but failed in custom artifact discovery or Pages publishing. The last direct API deployment (run 45760633876) created a deployment but received deployment_failed. Branch publishing removes the custom machinery. It does not guarantee GitHub service availability. If publishing fails, inspect the native pages build and deployment workflow and verify the source setting.

Public URL: https://rstevens-dev.github.io/ProtonLink/

The entire public branch may be served by Pages; do not commit private credentials or personal configuration. The public simulator defaults to offline simulation. Live equipment mode requires a locally operated bridge and explicit connection; commands require separate opt-in. The final branding image is optional and loaded from assets/branding/ProtonLink.png when present.

## Beta release preflight

The beta workflow builds the watch firmware and both Mac simulator packages,
runs regression tests, then verifies all three ZIP files before publishing the
prerelease. Verification checks archive integrity, required executables and
notices, and that the watch's bootloader, partition table and application match
the supported flash layout. The application must start at, and fit within,
the factory partition described by the packaged ESP-IDF table. An otherwise
valid layout that changes the released Beta 1 settings region warns without
blocking publication. The warning appears at the top of the prerelease notes;
back up the watch before flashing and be prepared to reconfigure it. Invalid
layouts still fail. This check does not replace a physical upgrade test.
To run this check against a local staging directory, use Python 3.11 or later:

```sh
python3 scripts/verify_release.py release
(cd release && shasum -a 256 -c SHA256SUMS.txt)
```

For downloaded assets, use only the second command, from the directory containing
the ZIPs and the published `SHA256SUMS.txt`. Do not regenerate the manifest to
verify a download. Checksums detect a mismatch against the published files; they
are not a signature. The Mac simulator packages are ad-hoc signed, not notarized.

## Stable release gates

- Record the exact ProtonLink and GPStar versions validated on physical equipment;
  distinguish supported, simulation-tested, and hardware-verified configurations.
  Use the [hardware acceptance checklist](ROADMAP.md#hardware-acceptance-checklist).
- Verify a settings-preserving upgrade on the supported watch and document the
  tested recovery path. Green CI alone does not clear this gate.
- Review the approved industrial watch UI on the physical display and in the
  simulators. Keep connection state, warnings, and Field Lock recognizable
  without relying on color. See the [visual direction](BRANDING.md).
- Resolve the project's license with the owner and verify permission and
  attribution for any new distributed artwork. Do not label a candidate stable
  before the outstanding gates are cleared.
