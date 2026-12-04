import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

from scripts import verify_release as release


class VerifyReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.flash_files = {
            "0x0": "bootloader/bootloader.bin",
            "0x8000": "partition_table/partition-table.bin",
            "0x10000": "protonlink_watch.bin",
        }
        self.watch = {name: b"firmware" for name in self.flash_files.values()}
        self.watch["IBM-Plex-OFL.txt"] = b"font notice"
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

    def test_requires_nonempty_application_image(self):
        self.watch["protonlink_watch.bin"] = b""
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "missing or empty file: protonlink_watch"):
            release.verify_release(self.directory)

    def test_requires_all_images_declared_in_esp_manifest(self):
        self.flash_files["0x9000"] = "ota_data_initial.bin"
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "missing or empty file: ota_data_initial"):
            release.verify_release(self.directory)
        self.watch["ota_data_initial.bin"] = b"ota"
        self.write_watch()
        release.verify_release(self.directory)

    def test_rejects_bad_flash_map_and_unsafe_paths(self):
        self.flash_files["0x9000"] = "../outside.bin"
        self.write_watch()
        with self.assertRaisesRegex(ValueError, "invalid flash file path"):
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
