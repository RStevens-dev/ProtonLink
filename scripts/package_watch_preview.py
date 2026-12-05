"""Build a checksum-paired watch package for approved development bench tests."""

import argparse
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from scripts import verify_release

FILES = verify_release.WATCH_BINARIES | {"flasher_args.json", "IBM-Plex-OFL.txt", verify_release.WATCH_NOTICE}


def package(build: Path, out: Path, revision: str) -> None:
    out.mkdir(parents=True, exist_ok=True)
    digest_path = out / "SHA256SUMS.txt"
    notes_path = out / "BENCH-BUILD.txt"
    # Never leave a stale checksum beside a candidate that fails validation.
    for file in (digest_path, notes_path):
        file.unlink(missing_ok=True)
    with TemporaryDirectory(dir=out) as temp:
        candidate = Path(temp) / verify_release.WATCH
        with ZipFile(candidate, "w", compression=ZIP_DEFLATED) as archive:
            for relative in sorted(FILES):
                file = build / relative
                if not file.is_file() or not file.stat().st_size:
                    raise ValueError(f"Missing or empty watch build file: {relative}")
                archive.write(file, relative)
        advisory = verify_release.verify_archive(candidate, require_watch_notices=True)
        with candidate.open("rb") as source:
            digest = hashlib.file_digest(source, "sha256").hexdigest()
        candidate.replace(out / verify_release.WATCH)
    digest_path.write_text(f"{digest}  {verify_release.WATCH}\n", encoding="ascii")
    notes = [
        "ProtonLink DEVELOPMENT BENCH BUILD. Not a stable release.",
        f"Source: {revision}",
        "Waveshare ESP32-S3-Touch-AMOLED-2.06 watch only. Not GPStar pack firmware.",
        "Keep the Watch ZIP and SHA256SUMS.txt together. Back up the exact watch before writing.",
        "Use the browser flasher bench record in docs/BROWSER_FLASHER_BENCH.md.",
    ]
    if advisory:
        notes.append(f"Settings advisory: {advisory}")
    notes_path.write_text("\n".join(notes) + "\n", encoding="utf-8")


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("build", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--revision", required=True)
    args = cli.parse_args()
    try:
        package(args.build, args.out, args.revision)
    except (OSError, ValueError) as error:
        cli.exit(1, f"Bench package failed: {error}\n")


if __name__ == "__main__":
    main()
