"""Verify packaged ProtonLink beta artifacts before publishing a release."""
import argparse
import hashlib
import json
from pathlib import Path
from struct import Struct
from zipfile import BadZipFile, ZipFile

WATCH = "ProtonLink-Watch-ESP32-S3.zip"
MACS = ("ProtonLink-Mac-arm64.zip", "ProtonLink-Mac-x86_64.zip")
BOOTLOADER = "bootloader/bootloader.bin"
PARTITION_TABLE = "partition_table/partition-table.bin"
APPLICATION = "protonlink_watch.bin"
WATCH_BINARIES = {BOOTLOADER, PARTITION_TABLE, APPLICATION}
# Supported ESP32-S3 release configuration; the app location comes from the
# packaged table, not from a second hardcoded application offset.
BOOTLOADER_OFFSET = 0x0
TABLE_OFFSET = 0x8000
SECTOR_SIZE = 0x1000
FLASH_LIMIT = 16 * 1024 * 1024
# Keep the released Beta 1 settings region until an explicit migration exists.
NVS_OFFSET, NVS_SIZE = 0x9000, 0x40000
# ESP-IDF v5.4.3 partition format:
# https://github.com/espressif/esp-idf/blob/v5.4.3/components/partition_table/gen_esp32part.py
PARTITION_RECORD = Struct("<HBBII16sI")
PARTITION_BYTES = 0xC00
CHECKSUM_MARKER = bytes.fromhex("ebeb" + "ff" * 14)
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


def factory_partition(data):
    """Read and validate the supported ESP-IDF layout, returning app bounds."""
    if len(data) != PARTITION_BYTES:
        raise ValueError("invalid ESP-IDF partition table length")
    partitions = []
    for pos in range(0, len(data), PARTITION_RECORD.size):
        entry = data[pos:pos + PARTITION_RECORD.size]
        if entry.startswith(CHECKSUM_MARKER):
            # MD5 is the ESP-IDF table checksum, not an authenticity claim.
            if entry[16:] != hashlib.md5(data[:pos], usedforsecurity=False).digest():
                raise ValueError("partition table checksum mismatch")
            if any(byte != 0xFF for byte in data[pos + PARTITION_RECORD.size:]):
                raise ValueError("unexpected data after partition table checksum")
            break
        magic, kind, subtype, start, size, _label, _flags = PARTITION_RECORD.unpack(entry)
        if magic != 0x50AA:
            raise ValueError("invalid ESP-IDF partition entry or missing checksum")
        alignment = 0x10000 if kind == 0 else SECTOR_SIZE
        if (start < TABLE_OFFSET + SECTOR_SIZE or start % alignment or
                not size or size % SECTOR_SIZE or start + size > FLASH_LIMIT):
            raise ValueError("invalid ESP-IDF partition range or alignment")
        partitions.append((start, start + size, kind, subtype))
    else:
        raise ValueError("missing ESP-IDF partition table checksum")

    locations = sorted(partitions)
    if any(left[1] > right[0] for left, right in zip(locations, locations[1:])):
        raise ValueError("overlapping ESP-IDF partitions")
    if (NVS_OFFSET, NVS_OFFSET + NVS_SIZE, 1, 2) not in partitions:
        raise ValueError("partition table changes the released NVS settings region")
    factory = [(start, end) for start, end, kind, subtype in partitions
               if (kind, subtype) == (0, 0)]
    if len(factory) != 1:
        raise ValueError("partition table must have exactly one factory app")
    return factory[0]


def verify_flash_map(archive, flash_files):
    """Accept only the supported bootloader, partition table and factory app."""
    if not isinstance(flash_files, dict):
        raise ValueError("flasher_args.json has no flash_files mapping")
    offsets = {}
    for offset, member in flash_files.items():
        address = int(offset, 0)
        if address < 0 or address in offsets.values():
            raise ValueError(f"invalid or duplicate flash offset: {offset}")
        if not isinstance(member, str) or member not in WATCH_BINARIES or member in offsets:
            raise ValueError(f"unexpected or duplicate flash image: {member!r}")
        offsets[member] = address
    if WATCH_BINARIES != offsets.keys():
        raise ValueError("flash_files does not reference all required watch images")

    if offsets[BOOTLOADER] != BOOTLOADER_OFFSET or offsets[PARTITION_TABLE] != TABLE_OFFSET:
        raise ValueError("incorrect ESP32-S3 bootloader or partition table offset")
    if archive.getinfo(BOOTLOADER).file_size > TABLE_OFFSET - BOOTLOADER_OFFSET:
        raise ValueError("bootloader image crosses the partition table offset")
    if archive.getinfo(PARTITION_TABLE).file_size != PARTITION_BYTES:
        raise ValueError("invalid ESP-IDF partition table length")

    start, end = factory_partition(archive.read(PARTITION_TABLE))
    if offsets[APPLICATION] != start:
        raise ValueError(f"app offset does not match the factory partition at {start:#x}")
    if archive.getinfo(APPLICATION).file_size > end - start:
        raise ValueError("app image exceeds the factory partition")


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
            verify_flash_map(archive, flash_files)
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
