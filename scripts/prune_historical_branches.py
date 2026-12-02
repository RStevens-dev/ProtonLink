#!/usr/bin/env python3
"""Preview or remove only the audited, redundant ProtonLink remote refs."""
import argparse
import subprocess

BASELINE = "c69855713fb5d82f3e8943f4e577118a83b1e4ea"
ARCHIVE = "archive/controller-v2-alpha-1.4"
CANDIDATES = [
    ("cleanup/public-simulator-foundation", "76fa7fd95a56798c709dcf754e14039b6784ec9e"),
    ("development/gpstar-v1-hardening", "b9415ea47c68cf3c41d7223c8252533482bd8bea"),
    ("development/native-waveshare-watch", "3a25c08ca76c063686232f5c51d8b400e052987c"),
    ("docs/owner-quick-start", "1e61f941cd2a59af5d6f05826c59cdd09d003715"),
    ("feature/asset-driven-ui", "8b0aa797d032601f80799af1b541d6c76d8b4b98"),
    ("feature/batch-1-reliability", "8c4a5865d6f807f4f19575027eadca0207a16fce"),
    ("feature/batch-2-field", "3893c24e792ebba4ca8765db770286dd98b18b84"),
    ("feature/batch-3-immersion", "1dbca2f7fb1532b4e7f706f30c0c5fd7d9129832"),
    ("feature/batch-4-live-readonly", "d002a50c9a826d0354f5db4ff020d0331e916e55"),
    ("feature/batch-5-live-commands", "13c14e0b678f65e4d379717fa68c125b40018f33"),
    ("feature/controller-v2", "77e63199a541dfef2f5431380aecda3d196f6342"),
    ("feature/gen1-refinements", "cb2a8814fc1e10ea4bc88c3a0ef1f55023ff80cc"),
    ("feature/native-desktop-live-control-20261129", "0d2ec6984552f7c2fb77349315dc546826929621"),
    ("feature/pack-aware-controls", "f91dcbab808a0569531a06736cfc2d2f42df34b4"),
    ("feature/updated-gpstar-capabilities-20261129", "28b60ad808c29ed23ce037dbf77980e91b8f90a5"),
    ("fix/beta-2-rearm-track-persistence", "5d04445af29ce2b578934dd00768a1766ee01962"),
    ("fix/gpstar-v6.2.2-compatibility", "3dab022cd9e8b8e8d2ad288d7ba9b63aa9319a18"),
    ("fix/legacy-live-telemetry", "09e39b1cb433f0fb2db06423642a192ef59da2c9"),
    ("fix/legacy-super-hero-power", "10b4c1fe50057f18e69e61f62dcaa130c8bb6078"),
    ("fix/reuse-native-desktop-dependencies-20261126", "2ca8372660c253585f758042ad59ee2b05cdeaba"),
    ("fix/safari-live-fetch", "9b9f620bf9939c31ec307fbdc2635eff8aa2a9df"),
]

def git(*args, capture=False):
    result = subprocess.run(["git", *args], check=True, text=True, capture_output=capture)
    return result.stdout.strip() if capture else None

def remote_tip(branch):
    out = git("ls-remote", "--heads", "origin", f"refs/heads/{branch}", capture=True)
    return out.split()[0] if out else None

def ancestor(sha, head):
    return subprocess.run(["git", "merge-base", "--is-ancestor", sha, head]).returncode == 0

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Delete only verified remote refs")
    args = parser.parse_args()
    valid = {"https://github.com/rstevens-dev/protonlink", "git@github.com:rstevens-dev/protonlink", "ssh://git@github.com/rstevens-dev/protonlink"}
    for command in [("remote", "get-url", "origin"), ("remote", "get-url", "--push", "origin")]:
        origin = git(*command, capture=True).lower().removesuffix(".git")
        if origin not in valid:
            raise SystemExit("Refusing: origin is not the original ProtonLink repository.")
    git("fetch", "--prune", "origin")
    head = git("rev-parse", "origin/main", capture=True)
    if not ancestor(BASELINE, head):
        raise SystemExit("Refusing: main does not contain the audited baseline.")
    plan = []
    for branch, expected in CANDIDATES:
        actual = remote_tip(branch)
        if actual is None:
            print(f"Already absent: {branch}")
            continue
        if actual != expected:
            raise SystemExit(f"Refusing: {branch} changed since audit.")
        if branch == "feature/controller-v2":
            if remote_tip(ARCHIVE) != expected:
                raise SystemExit("Refusing: retained archive differs.")
        elif not ancestor(actual, head):
            raise SystemExit(f"Refusing: {branch} contains unique commits.")
        plan.append((branch, actual))
        print(f"{'DELETE' if args.apply else 'Would delete'}: {branch} {actual[:12]}")
    if not args.apply:
        print(f"Preview only: {len(plan)} candidates. Use --apply to execute.")
        return
    for branch, sha in plan:
        if branch == "feature/controller-v2" and remote_tip(ARCHIVE) != sha:
            raise SystemExit("Refusing: retained archive changed.")
        if not ancestor(BASELINE, remote_tip("main") or ""):
            raise SystemExit("Refusing: main changed unexpectedly; fetch and review.")
        ref = f"refs/heads/{branch}"
        git("push", f"--force-with-lease={ref}:{sha}", "origin", f":{ref}")
    print(f"Removed {len(plan)} verified remote refs.")

if __name__ == "__main__":
    main()
