# GitHub Pages deployment

The [public site](https://rstevens-dev.github.io/ProtonLink/) starts in offline
simulation. Live equipment control requires a local bridge and a separate
opt-in for commands. GitHub Pages can serve files from the whole public branch,
so never commit private settings or credentials.

## Required repository setting

In [the repository's Pages settings](https://github.com/RStevens-dev/ProtonLink/settings/pages),
choose **Deploy from a branch → main → / (root)** and save. GitHub publishes
`main` after changes reach it. The root page opens `./simulator/`. The
`.nojekyll` file tells GitHub to serve files without processing them as a
Jekyll project. The simulator uses `assets/branding/ProtonLink.png` if present.

## Regression testing

[Simulator regression tests](../.github/workflows/pages.yml) runs on pushes to
`main` and `dev`, on pull requests, and when started manually. It tests the
shared code, JavaScript syntax, and whether the entry page points to files that
exist. Check the results before merging. A site publish is separate from these
tests; this workflow does not upload the site or have permission to deploy it.

## Verify a download

Download the ZIP and `SHA256SUMS.txt` from the same
[GitHub release](https://github.com/RStevens-dev/ProtonLink/releases). Before
opening the ZIP, run the command for your system in the download folder and
compare the 64-character checksum to the one beside that exact filename.

| System | Example for the watch ZIP |
| --- | --- |
| macOS | `shasum -a 256 ProtonLink-Watch-ESP32-S3.zip` |
| Linux | `sha256sum ProtonLink-Watch-ESP32-S3.zip` |
| Windows PowerShell | `Get-FileHash -Algorithm SHA256 ProtonLink-Watch-ESP32-S3.zip` |

For the Mac simulator, substitute the name of the Apple Silicon or Intel ZIP.
If the checksums do not match, do not extract, run, or flash the download. A
checksum checks for a mismatch against the published file; it is not a signature.

## Beta release workflow

Pushing a tag that matches `v2.0.0-beta.*` starts the
[beta workflow](../.github/workflows/beta-release.yml). The workflow can publish
a GitHub prerelease if its checks pass, so **never push a release tag to test the
workflow**. Publish only with explicit approval. Review the package contents,
checksums, and owner-facing notes before sharing. Mac builds are ad-hoc signed,
not notarized by Apple. See the [release status](RELEASE_STATUS.md) and
[hardware checklist](ROADMAP.md#hardware-acceptance-checklist).

## Rationale

GitHub's built-in branch publishing replaced the custom deployment process
after November 26, 2026 runs passed tests but failed to publish. For example,
run `45760633876` created a deployment that ended in `deployment_failed`.
If the site stops updating, check the native Pages build and deployment
workflow and confirm the source is still `main`.

## Beta release preflight

Before publishing, the workflow builds the watch firmware and both Mac
packages, tests the simulator, and checks the watch and Mac ZIPs and the
editable artwork downloads. The watch check verifies that the firmware files
agree with the flash layout in the package, including where the app starts and
how much space it can use.

An otherwise valid layout that changes the released Beta 1 settings region
produces a warning at the top of the prerelease notes, not a failure. Back up
the watch before updating and be prepared to set it up again. An invalid layout
still fails. These checks do not prove an update works on the watch.

To check a local staging folder, use Python 3.11 or later:

```sh
python3 scripts/verify_release.py release
(cd release && shasum -a 256 -c SHA256SUMS.txt)
```

For published downloads, use only the checksum step with the release's
`SHA256SUMS.txt`. Do not create a new checksum file to verify a download.

## Stable release gates

- List the exact ProtonLink and GPStar versions tested on equipment. Say
  separately what was tested only in simulation or was not run. Use the
  [hardware acceptance checklist](ROADMAP.md#hardware-acceptance-checklist).
- Run an update that should keep settings on the supported watch. Check that
  settings survive and document a recovery method tested on real hardware.
- Check the [approved watch design](BRANDING.md) on the physical display and
  in the simulators. Make the connection state, alerts, and Field Lock
  recognizable without color alone.
- Resolve the project's license with the owner. Verify permission and
  attribution for any new artwork before distributing it. Do not call a
  release stable while these requirements are open.
