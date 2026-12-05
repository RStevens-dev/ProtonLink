import hashlib
import json
from pathlib import Path
from struct import pack
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

from scripts import package_watch_preview as preview
from scripts import verify_release as release


def partition_fixture(app=0x50000, app_size=0x400000, nvs_size=0x40000, extra=()):
    # Representative ESP-IDF binary table for the released watch layout.
    entries = (
        (1, 2, 0x9000, nvs_size, b"nvs"),
        (1, 1, 0x49000, 0x1000, b"phy_init"),
        (0, 0, app, app_size, b"factory"),
        *extra,
    )
    payload = b"".join(pack("<HBBII16sI", 0x50AA, *entry, 0) for entry in entries)
    checksum = bytes.fromhex("ebeb" + "ff" * 14)
    table = payload + checksum + hashlib.md5(payload, usedforsecurity=False).digest()
    return table.ljust(0xC00, bytes.fromhex("ff"))


class VerifyReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.flash_files = {
            "0x0": "bootloader/bootloader.bin",
            "0x8000": "partition_table/partition-table.bin",
            "0x50000": "protonlink_watch.bin",
        }
        self.watch = {name: b"firmware" for name in self.flash_files.values()}
        self.watch[release.PARTITION_TABLE] = partition_fixture()
        self.watch["IBM-Plex-OFL.txt"] = b"font notice"
        self.watch[release.WATCH_NOTICE] = b"SDK and managed component notices"
        self.write_watch()
        for filename in release.MACS:
            self.write_zip(filename, {name: b"desktop" for name in release.DESKTOP_FILES})

    def write_zip(self, filename, members):
        with ZipFile(self.directory / filename, "w") as archive:
            for name, content in members.items():
                archive.writestr(name, content)

    def write_watch(self):
        self.watch["flasher_args.json"] = json.dumps({"flash_files": self.flash_files})
        self.write_zip(release.WATCH, self.watch)

    def test_writes_only_expected_assets_in_checksum_manifest(self):
        (self.directory / "not-for-release.zip").touch()
        lines = release.verify_release(self.directory).splitlines()
        self.assertEqual(lines, [
            f"{hashlib.sha256((self.directory / name).read_bytes()).hexdigest()}  {name}"
            for name in sorted((release.WATCH, *release.MACS))
        ])

    def test_preview_pairs_checksum_only_with_the_verified_watch_zip(self):
        source, out = self.directory / "build", self.directory / "bench"
        with ZipFile(self.directory / release.WATCH) as original:
            original.extractall(source)
        (source / "not-a-bench-file.txt").write_text("not for export")
        preview.package(source, out, "tested-revision")
        package = out / release.WATCH
        self.assertIsNone(release.verify_archive(package))
        with ZipFile(package) as archive:
            self.assertEqual(set(archive.namelist()), preview.FILES)
        digest = hashlib.sha256(package.read_bytes()).hexdigest()
        self.assertEqual((out / "SHA256SUMS.txt").read_text(), f"{digest}  {release.WATCH}\n")
        self.assertIn("Source: tested-revision", (out / "BENCH-BUILD.txt").read_text())
        (source / release.APPLICATION).unlink()
        with self.assertRaisesRegex(ValueError, "Missing or empty watch build file"):
            preview.package(source, out, "next-revision")
        self.assertFalse((out / "SHA256SUMS.txt").exists())

    def test_requires_notices_for_new_but_not_historical_watch_zips(self):
        release.verify_release(self.directory, require_watch_notices=True)
        for notice in (None, b""):
            with self.subTest(notice=notice):
                if notice is None:
                    self.watch.pop(release.WATCH_NOTICE)
                else:
                    self.watch[release.WATCH_NOTICE] = notice
                self.write_watch()
                release.verify_release(self.directory)
                with self.assertRaisesRegex(ValueError, "missing or empty file: THIRD-PARTY-NOTICES"):
                    release.verify_release(self.directory, require_watch_notices=True)

    def test_requires_nonempty_application_image(self):
        self.watch["protonlink_watch.bin"] = b""
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "missing or empty file: protonlink_watch"):
            release.verify_release(self.directory)

    def replace_app_offset(self, offset):
        self.flash_files[offset] = self.flash_files.pop("0x50000")
        self.write_watch()

    def test_rejects_app_offset_inside_settings_storage(self):
        self.replace_app_offset("0x10000")
        with self.assertRaisesRegex(ValueError, "app offset does not match"):
            release.verify_release(self.directory)

    def test_reads_factory_offset_from_partition_table(self):
        self.watch[release.PARTITION_TABLE] = partition_fixture(app=0x60000)
        self.replace_app_offset("0x60000")
        release.verify_release(self.directory)

    def run_verifier(self):
        advisory_file = self.directory / "release-warnings.txt"
        result = subprocess.run(
            [sys.executable, release.__file__, self.directory, "--warnings-file", advisory_file],
            capture_output=True, text=True,
        )
        return result, advisory_file

    def test_valid_layout_reusing_old_settings_space_warns_without_failure(self):
        self.watch[release.PARTITION_TABLE] = partition_fixture(
            app=0x20000, app_size=0x10000, nvs_size=0x10000,
        )
        self.replace_app_offset("0x20000")
        result, advisory_file = self.run_verifier()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("may overwrite", result.stderr)
        self.assertIn("Back up the watch before flashing", advisory_file.read_text())
        self.assertEqual(len((self.directory / "SHA256SUMS.txt").read_text().splitlines()), 3)

    def test_setting_partition_resize_warns_even_without_app_overlap(self):
        self.watch[release.PARTITION_TABLE] = partition_fixture(nvs_size=0x30000)
        self.write_watch()
        advisories = []
        release.verify_release(self.directory, report_warning=advisories.append)
        self.assertEqual(advisories, [release.SETTINGS_WARNING])

    def test_existing_settings_region_emits_no_warning(self):
        result, advisory_file = self.run_verifier()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, "")
        self.assertEqual(advisory_file.read_text(), "")

    def test_rejects_oversized_app(self):
        self.watch[release.PARTITION_TABLE] = partition_fixture(app_size=0x1000)
        self.watch[release.APPLICATION] = b"x" * 0x1001
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "app image exceeds"):
            release.verify_release(self.directory)

    def test_rejects_shifted_bootloader_or_partition_table(self):
        original = self.flash_files.copy()
        for old, new in (("0x0", "0x1000"), ("0x8000", "0x9000")):
            with self.subTest(old=old):
                self.flash_files = original.copy()
                self.flash_files[new] = self.flash_files.pop(old)
                self.write_watch()
                with self.assertRaisesRegex(ValueError, "bootloader or partition table offset"):
                    release.verify_release(self.directory)

    def test_rejects_bootloader_overlapping_table(self):
        self.watch[release.BOOTLOADER] = b"x" * 0x8001
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "bootloader image crosses"):
            release.verify_release(self.directory)

    def test_rejects_invalid_or_incompatible_partition_tables(self):
        valid = partition_fixture()
        cases = (
            (valid[:16] + b"X" + valid[17:], "checksum mismatch"),
            (valid[:-1], "partition table length"),
            (partition_fixture(app=0x10000), "overlapping ESP-IDF partitions"),
            (partition_fixture(app=0xD00000), "partition range"),
            (partition_fixture(extra=((0, 0, 0x500000, 0x1000, b"other"),)),
             "exactly one factory app"),
        )
        for table, message in cases:
            with self.subTest(message=message):
                self.watch[release.PARTITION_TABLE] = table
                self.write_watch()
                with self.assertRaisesRegex(ValueError, message):
                    release.verify_release(self.directory)

    def test_rejects_bad_flash_map_and_extra_images(self):
        for unexpected in ("../outside.bin", "ota_data_initial.bin", release.APPLICATION):
            with self.subTest(image=unexpected):
                self.flash_files["0x9000"] = unexpected
                self.write_watch()
                with self.assertRaisesRegex(ValueError, "unexpected or duplicate flash image"):
                    release.verify_release(self.directory)
        self.flash_files = {}
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "does not reference all required watch images"):
            release.verify_release(self.directory)

    def test_detects_corrupted_archive_member(self):
        path = self.directory / release.MACS[0]
        path.write_bytes(path.read_bytes().replace(b"desktop", b"corrupt", 1))
        with self.assertRaisesRegex(ValueError, "integrity check"):
            release.verify_release(self.directory)

    def test_cli_removes_stale_checksum_manifest_on_failed_verification(self):
        package = self.directory / release.MACS[0]
        self.write_zip(package.name, {"dist/ProtonLinkDesktop": b"desktop"})
        checksum = self.directory / "SHA256SUMS.txt"
        checksum.write_text("stale", encoding="ascii")
        script = Path(release.__file__)
        result = subprocess.run([sys.executable, script, self.directory], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(package.name, result.stderr)
        self.assertFalse(checksum.exists())


if __name__ == "__main__":
    unittest.main()
