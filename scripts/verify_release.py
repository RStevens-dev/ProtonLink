"""Verify packaged ProtonLink beta artifacts before publishing a release."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
from zipfile import BadZipFile, ZipFile

WATCH = "ProtonLink-Watch-ESP32-S3.zip"
MACS = ("ProtonLink-Mac-arm64.zip", "ProtonLink-Mac-x86_64.zip")
WATCH_BINARIES = {
    "bootloader/bootloader.bin",
    "partition_table/partition-table.bin",
    "protonlink_watch.bin",
}
DESKTOP_FILES = {
    "dist/ProtonLinkDesktop",
    "dist/SDL2-LICENSE.txt",
    "dist/cJSON-LICENSE",
    "dist/LVGL-LICENSE.txt",
    "dist/IBM-Plex-OFL.txt",
}


def require_files(archive, paths):
    for path in sorted(paths):
        if path not in archive.namelist() or not archive.getinfo(path).file_size:
            raise ValueError(f"missing or empty file: {path}")


def verify_archive(path):
    with ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError("duplicate archive entries")
        if archive.testzip() is not None:
            raise ValueError("archive member failed its integrity check")
        if path.name == WATCH:
            require_files(archive, WATCH_BINARIES | {"flasher_args.json", "IBM-Plex-OFL.txt"})
            manifest = json.loads(archive.read("flasher_args.json"))
            flash_files = manifest.get("flash_files") if isinstance(manifest, dict) else None
            if not isinstance(flash_files, dict):
                raise ValueError("flasher_args.json has no flash_files mapping")
            offsets = set()
            files = set()
            for offset, member in flash_files.items():
                address = int(offset, 0)
                if address < 0 or address in offsets:
                    raise ValueError(f"invalid or duplicate flash offset: {offset}")
                offsets.add(address)
                if not isinstance(member, str) or not member.endswith(".bin"):
                    raise ValueError("flash_files must reference .bin files")
                relative = PurePosixPath(member)
                if relative.is_absolute() or ".." in relative.parts or "\\" in member:
                    raise ValueError(f"invalid flash file path: {member}")
                files.add(relative.as_posix())
            if not WATCH_BINARIES <= files:
                raise ValueError("flash_files does not reference all required watch images")
            require_files(archive, files)
        else:
            require_files(archive, DESKTOP_FILES)


def verify_release(directory):
    """Return a checksum manifest only if all three expected archives pass."""
    checksums = []
    for name in sorted((WATCH, *MACS)):
        path = directory / name
        try:
            verify_archive(path)
            with path.open("rb") as artifact:
                digest = hashlib.file_digest(artifact, "sha256").hexdigest()
        except (BadZipFile, OSError, ValueError, RuntimeError) as exc:
            raise ValueError(f"{name}: {exc}") from exc
        checksums.append(f"{digest}  {name}\n")
    return "".join(checksums)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    manifest = args.directory / "SHA256SUMS.txt"
    try:
        manifest.unlink(missing_ok=True)
        manifest.write_text(verify_release(args.directory), encoding="ascii")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Release verification failed: {exc}\n")


if __name__ == "__main__":
    main()
