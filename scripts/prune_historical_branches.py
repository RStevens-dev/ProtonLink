#!/usr/bin/env python3
"""Preview or safely consolidate the audited ProtonLink branches into main."""
import argparse
import subprocess

BASELINE = "c69855713fb5d82f3e8943f4e577118a83b1e4ea"
# Lightweight history tags, deliberately outside the beta-release tag pattern.
HISTORY = [
    ("archive/controller-v2-alpha-1.4", "history/controller-v2-alpha-1.4", "77e63199a541dfef2f5431380aecda3d196f6342"),
    ("backup/main-before-waveshare", "history/main-before-waveshare", "77b85631f2a49e12fce4b10f3f8b7b2c2256d179"),
    ("recovery/alpha-1.2", "history/recovery-alpha-1.2", "a21a0fe1548c0645c43f88d5d792158a60dac5b9"),
    ("release/waveshare-amoled-206", "history/waveshare-amoled-206", "2f250ee5448f6c8586e5355eed71286b2b99c76a"),
]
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
    ("develop", "c69855713fb5d82f3e8943f4e577118a83b1e4ea"),
    ("archive/controller-v2-alpha-1.4", "77e63199a541dfef2f5431380aecda3d196f6342"),
    ("backup/main-before-waveshare", "77b85631f2a49e12fce4b10f3f8b7b2c2256d179"),
    ("recovery/alpha-1.2", "a21a0fe1548c0645c43f88d5d792158a60dac5b9"),
    ("release/waveshare-amoled-206", "2f250ee5448f6c8586e5355eed71286b2b99c76a"),
]
ARCHIVED = {branch: tag for branch, tag, _ in HISTORY}
ARCHIVED["feature/controller-v2"] = "history/controller-v2-alpha-1.4"

def git(*args, capture=False):
    result = subprocess.run(["git", *args], check=True, text=True, capture_output=capture)
    return result.stdout.strip() if capture else None

def remote_refs():
    output = git("ls-remote", "--refs", "origin", "refs/heads/*", "refs/tags/history/*", capture=True)
    return {ref: sha for sha, ref in (line.split() for line in output.splitlines())}

def ancestor(sha, head):
    return subprocess.run(["git", "merge-base", "--is-ancestor", sha, head]).returncode == 0

def plan_cleanup(refs, head):
    if refs.get("refs/heads/main") != head or not ancestor(BASELINE, head):
        raise SystemExit("Refusing: main moved or no longer contains the audited baseline; fetch and review.")
    create_tags, delete_branches = [], []
    for branch, tag, expected in HISTORY:
        tip = refs.get("refs/heads/" + branch)
        saved = refs.get("refs/tags/" + tag)
        if tip is not None and tip != expected:
            raise SystemExit(f"Refusing: {branch} changed since audit.")
        if saved is not None and saved != expected:
            raise SystemExit(f"Refusing: existing tag {tag} points elsewhere.")
        if saved is None:
            if tip != expected:
                raise SystemExit(f"Refusing: {branch} is absent and {tag} has not been verified.")
            create_tags.append((tag, expected))
    for branch, expected in CANDIDATES:
        tip = refs.get("refs/heads/" + branch)
        if tip is None:
            continue
        if tip != expected:
            raise SystemExit(f"Refusing: {branch} changed since audit.")
        if branch not in ARCHIVED and not ancestor(tip, head):
            raise SystemExit(f"Refusing: {branch} contains unique commits.")
        delete_branches.append((branch, tip))
    return create_tags, delete_branches

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Create verified history tags, then delete only audited refs")
    args = parser.parse_args()
    valid = {"https://github.com/rstevens-dev/protonlink", "git@github.com:rstevens-dev/protonlink", "ssh://git@github.com/rstevens-dev/protonlink"}
    for command in [("remote", "get-url", "origin"), ("remote", "get-url", "--push", "origin")]:
        origin = git(*command, capture=True).lower().removesuffix(".git")
        if origin not in valid:
            raise SystemExit("Refusing: origin is not the original ProtonLink repository.")
    git("fetch", "--prune", "origin")
    head = git("rev-parse", "origin/main", capture=True)
    tags, branches = plan_cleanup(remote_refs(), head)
    for tag, sha in tags:
        print(f"Would create tag: {tag} {sha[:12]}")
    for branch, sha in branches:
        print(f"Would delete branch: {branch} {sha[:12]}")
    if not args.apply:
        print(f"Preview only: {len(tags)} new tags, {len(branches)} branches. Use --apply to execute.")
        return
    # Preserve historical commits on the remote BEFORE removing any branch.
    if tags:
        git("push", "--atomic", "origin", *(f"{sha}:refs/tags/{tag}" for tag, sha in tags))
    refs = remote_refs()
    for _, tag, expected in HISTORY:
        if refs.get("refs/tags/" + tag) != expected:
            raise SystemExit(f"Refusing: remote history tag {tag} is missing or incorrect.")
    remaining_tags, remaining_branches = plan_cleanup(refs, head)
    if remaining_tags or remaining_branches != branches:
        raise SystemExit("Refusing: remote refs changed during cleanup; rerun preview.")
    if branches:
        # All-or-nothing deletion; individual leases reject changed branch tips.
        leases = [f"--force-with-lease=refs/heads/{branch}:{sha}" for branch, sha in branches]
        deletions = [f":refs/heads/{branch}" for branch, _ in branches]
        git("push", "--atomic", *leases, "origin", *deletions)
    after = remote_refs()
    if any("refs/heads/" + branch in after for branch, _ in branches):
        raise SystemExit("Remote deletion verification failed.")
    if any(after.get("refs/tags/" + tag) != sha for _, tag, sha in HISTORY):
        raise SystemExit("Remote history tag verification failed.")
    print(f"Verified {len(HISTORY)} history tags; removed {len(branches)} audited remote branches.")

if __name__ == "__main__":
    main()
