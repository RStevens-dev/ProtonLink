# Branch audit — single-main strategy (2026-12-02)

**Historical audit.** The remote refs were checked on 2026-12-04: all four recovery tags resolve to the audited commits, and none of the removal candidates remains a branch. The web flasher was a separate temporary branch at the time of this audit. The later [two-branch development workflow](DEVELOPMENT.md) supersedes this plan. The execution notes below are retained for provenance; do not rerun the cleanup for this audit.

Baseline: `c69855713fb5d82f3e8943f4e577118a83b1e4ea`. The original audit found 24 ancestors of main, three diverged branch names (two share the same commit), and main itself. Develop was fast-forwarded without losing work. The owner subsequently approved replacing the seven-branch retention plan with **main as the sole permanent branch**.

## Retain only active work

- `main`: sole permanent branch, source of truth.
- `feature/web-flasher`: temporary, four unique commits, pending installation work.
- Open pull request branches: temporary until merged.

Historical recovery points become lightweight Git tags, not active branches or new downloadable releases. These tags do not match the beta release workflow.

| Previous branch | History tag | Audited commit |
| --- | --- | --- |
| `archive/controller-v2-alpha-1.4` | `history/controller-v2-alpha-1.4` | `77e63199a541dfef2f5431380aecda3d196f6342` |
| `backup/main-before-waveshare` | `history/main-before-waveshare` | `77b85631f2a49e12fce4b10f3f8b7b2c2256d179` |
| `recovery/alpha-1.2` | `history/recovery-alpha-1.2` | `a21a0fe1548c0645c43f88d5d792158a60dac5b9` |
| `release/waveshare-amoled-206` | `history/waveshare-amoled-206` | `2f250ee5448f6c8586e5355eed71286b2b99c76a` |

The redundant feature/controller-v2 branch shares the archived Alpha 1.4 commit. No historical work is intentionally discarded.

## Removal candidates

26 audited remote branch refs will be removed only after the four recovery tags are verified remotely. No open cleanup PR branch is included.

| Branch | Audited tip |
| --- | --- |
| `cleanup/public-simulator-foundation` | `76fa7fd95a56798c709dcf754e14039b6784ec9e` |
| `development/gpstar-v1-hardening` | `b9415ea47c68cf3c41d7223c8252533482bd8bea` |
| `development/native-waveshare-watch` | `3a25c08ca76c063686232f5c51d8b400e052987c` |
| `docs/owner-quick-start` | `1e61f941cd2a59af5d6f05826c59cdd09d003715` |
| `feature/asset-driven-ui` | `8b0aa797d032601f80799af1b541d6c76d8b4b98` |
| `feature/batch-1-reliability` | `8c4a5865d6f807f4f19575027eadca0207a16fce` |
| `feature/batch-2-field` | `3893c24e792ebba4ca8765db770286dd98b18b84` |
| `feature/batch-3-immersion` | `1dbca2f7fb1532b4e7f706f30c0c5fd7d9129832` |
| `feature/batch-4-live-readonly` | `d002a50c9a826d0354f5db4ff020d0331e916e55` |
| `feature/batch-5-live-commands` | `13c14e0b678f65e4d379717fa68c125b40018f33` |
| `feature/controller-v2` | `77e63199a541dfef2f5431380aecda3d196f6342` |
| `feature/gen1-refinements` | `cb2a8814fc1e10ea4bc88c3a0ef1f55023ff80cc` |
| `feature/native-desktop-live-control-20261129` | `0d2ec6984552f7c2fb77349315dc546826929621` |
| `feature/pack-aware-controls` | `f91dcbab808a0569531a06736cfc2d2f42df34b4` |
| `feature/updated-gpstar-capabilities-20261129` | `28b60ad808c29ed23ce037dbf77980e91b8f90a5` |
| `fix/beta-2-rearm-track-persistence` | `5d04445af29ce2b578934dd00768a1766ee01962` |
| `fix/gpstar-v6.2.2-compatibility` | `3dab022cd9e8b8e8d2ad288d7ba9b63aa9319a18` |
| `fix/legacy-live-telemetry` | `09e39b1cb433f0fb2db06423642a192ef59da2c9` |
| `fix/legacy-super-hero-power` | `10b4c1fe50057f18e69e61f62dcaa130c8bb6078` |
| `fix/reuse-native-desktop-dependencies-20261126` | `2ca8372660c253585f758042ad59ee2b05cdeaba` |
| `fix/safari-live-fetch` | `9b9f620bf9939c31ec307fbdc2635eff8aa2a9df` |
| `develop` | `c69855713fb5d82f3e8943f4e577118a83b1e4ea` |
| `archive/controller-v2-alpha-1.4` | `77e63199a541dfef2f5431380aecda3d196f6342` |
| `backup/main-before-waveshare` | `77b85631f2a49e12fce4b10f3f8b7b2c2256d179` |
| `recovery/alpha-1.2` | `a21a0fe1548c0645c43f88d5d792158a60dac5b9` |
| `release/waveshare-amoled-206` | `2f250ee5448f6c8586e5355eed71286b2b99c76a` |

## Original owner execution plan

The connected GitHub interface cannot create tags, delete branches or change repository settings directly. From a trusted local clone of the original repository, after this PR is merged:

```sh
git switch main
git pull --ff-only origin main
python3 scripts/prune_historical_branches.py
```

Review the dry run, then execute:

```sh
python3 scripts/prune_historical_branches.py --apply
```

On Windows use `py -3` instead of `python3` if needed. The script checks the original fetch and push URLs, exact audited branch tips, ancestry and remote recovery tags. It creates tags in an atomic push before deleting branches in a separate atomic, lease-guarded push. A changed tip or conflicting tag stops the operation. Existing release tags are not altered. Preview does not change remote refs.

Do not execute while collaborators have active work on candidates. After the cleanup PRs merge, enable **Automatically delete head branches** under [repository settings](https://github.com/RStevens-dev/ProtonLink/settings) and remove any remaining merged temporary branches after checking their ancestry. Keep the web-flasher branch until its work is integrated. Do not treat the retained history tags as stable releases.
