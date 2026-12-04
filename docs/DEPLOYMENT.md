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
