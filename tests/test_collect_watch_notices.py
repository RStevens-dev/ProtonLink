import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.collect_watch_notices import collect, main


class CollectWatchNoticesTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.idf = self.root / "idf"
        self.managed = self.root / "managed"
        self.write("idf/LICENSE", "IDF notice")
        self.write("idf/components/json/cJSON/LICENSE", "cJSON notice")
        self.write("managed/lvgl__lvgl/LICENCE.txt", "LVGL notice")
        self.write("managed/waveshare__bsp/LICENSE.md", "BSP notice")
        self.write("managed/waveshare__bsp/NOTICE", "BSP attribution")
        self.write("managed/vendor__unknown/README.md", "not a notice")
        self.write("managed/vendor__unknown/examples/LICENSE", "nested example")

    def write(self, name, content):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(content, encoding="utf-8")

    def test_collects_required_and_detected_notices(self):
        result = collect(self.idf, self.managed)
        for content in ("IDF notice", "cJSON notice", "LVGL notice", "BSP notice", "BSP attribution"):
            self.assertEqual(result.count(content), 1)
        self.assertIn("No package-root notice file was collected for: vendor__unknown", result)
        self.assertNotIn("not a notice", result)
        self.assertNotIn("nested example", result)

    def test_reports_missing_required_notice(self):
        (self.managed / "lvgl__lvgl/LICENCE.txt").unlink()
        with self.assertRaisesRegex(ValueError, "Missing or empty notice for LVGL"):
            collect(self.idf, self.managed)

    def test_cli_keeps_no_stale_output_on_failure(self):
        out = self.root / "out.txt"
        out.write_text("stale", encoding="utf-8")
        (self.idf / "LICENSE").unlink()
        args = ["collect", "--idf", str(self.idf), "--managed", str(self.managed), "--out", str(out)]
        with patch("sys.argv", args), patch("sys.stderr"):
            with self.assertRaises(SystemExit) as exc:
                main()
        self.assertEqual(exc.exception.code, 1)
        self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
