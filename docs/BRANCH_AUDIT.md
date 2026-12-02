# Branch audit — 2026-12-02

Baseline: `c69855713fb5d82f3e8943f4e577118a83b1e4ea`. GitHub compare results showed 24 branches entirely behind main, three diverged branch names (two share an identical tip), and main itself. Develop was safely fast-forwarded to the baseline; it had no unique commits.

## Retain

| Branch | Why |
| --- | --- |
| main | Public source |
| develop | Optional integration baseline |
| archive/controller-v2-alpha-1.4 | 14 unique historical commits |
| backup/main-before-waveshare | Recovery pointer |
| recovery/alpha-1.2 | Physically exercised recovery baseline |
| release/waveshare-amoled-206 | Historical hardware release pointer |
| feature/web-flasher | Four unique commits; future installation work |

Keep current cleanup branches until their PRs are merged. Do not merge archived experiments indiscriminately.

## Removal candidates

These 21 audited references are either already ancestors of main or identical to the retained controller archive. A branch deletion removes the reference, not the integrated history.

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

The connector does not expose branch deletion. From a trusted local clone, run:

```sh
python3 scripts/prune_historical_branches.py
```

This previews candidates, fetches remote refs, and verifies the exact audited SHA and ancestry (or archive equality). To execute after reviewing the preview:

```sh
python3 scripts/prune_historical_branches.py --apply
```

On Windows use `py -3` instead of `python3` if needed. The script requires the original ProtonLink origin, uses a remote lease for each deletion, and stops if the remote tip changed. It never deletes main, develop, recovery or active cleanup branches. Do not run on a fork or while another contributor is using a candidate branch. Keep release tags unchanged.
