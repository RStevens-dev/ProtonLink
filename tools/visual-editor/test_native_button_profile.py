"""Audit profile validation and the generated visible native Pack assets."""
import base64
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

from PIL import Image

from native_button_profile import parse_native_profile


def profile(*buttons):
    return json.dumps({"format": "protonlink-button-profile", "version": 1, "buttons": buttons}).encode()


def picture(size=(25, 31)):
    b = io.BytesIO()
    Image.new("RGBA", size, (247, 19, 160, 255)).save(b, format="PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode("ascii")


class NativeButtonProfileTests(unittest.TestCase):
    def test_refuses_unreviewed_actions_slots_geometry_and_external_pictures(self):
        for buttons in (
            [{"slot": "pack.start", "action": "/restart"}],
            [{"slot": "field-lock.unlock", "action": "start"}],
            [{"slot": "pack.start", "action": "start", "hold": 1}],
            [{"slot": "pack.start", "action": "start"}, {"slot": "pack.start", "action": "vent"}],
            [{"slot": "pack.start", "picture": "https://example.invalid/button.png"}],
            [{"slot": "pack.start", "picture": picture((411, 1))}],
            [{"slot": "music.next", "action": "start"}],
        ):
            with self.subTest(buttons=buttons):
                with self.assertRaises(ValueError):
                    parse_native_profile(profile(*buttons))

    def test_explicit_profile_exports_fixed_pack_slots_and_state_art(self):
        editor = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            source = path / "buttons.json"
            source.write_bytes(profile(
                {"slot": "pack.start", "picture": picture(), "action": "next"},
                {"slot": "pack.stop", "action": "stream_slime"},
                {"slot": "music.next", "action": "start"},
            ))
            out, kit = path / "assets", path / "review.zip"
            args = [sys.executable, str(editor / "export_pack.py"), "--button-profile", str(source),
                    "--out", str(out), "--review-zip", str(kit)]
            if os.environ.get("PROTONLINK_TEST_CHROMIUM"):
                args += ["--chromium", os.environ["PROTONLINK_TEST_CHROMIUM"]]
            process = subprocess.run(args, capture_output=True, text=True)
            self.assertEqual(process.returncode, 0, process.stderr)
            self.assertIn("Skipped 1 non-Pack", process.stdout)
            self.assertIn("{PL_BIND_NEXT, PL_BIND_STREAM_SLIME, PL_BIND_DEFAULT}",
                          (out / "pl_pack_assets.h").read_text())
            controls = {x["id"]: x for x in json.loads((out / "pack-manifest.json").read_text())["controls"]}
            canonical = json.loads((editor / "design.json").read_text())
            pack = next(s["els"] for s in canonical["screens"] if s["name"] == "Pack")
            original = next(e for e in pack if e.get("action") == "start")
            self.assertEqual(controls["start"]["rect"], [original[k] for k in ("x","y","w","h")])
            self.assertEqual(controls["start"]["hold_ms"], 1000)
            self.assertEqual(controls["start"]["profile_hold_ms"], 0)
            self.assertEqual(controls["stop"]["profile_hold_ms"], 1000)
            self.assertNotIn("profile_action", controls["vent"])
            with Image.open(out / "pl_pack_start_normal.png") as image:
                self.assertEqual(image.getpixel((image.width//2, image.height//2)), (247, 19, 160))
            with ZipFile(kit) as archive:
                self.assertEqual(archive.read("source/button-profile.json"), source.read_bytes())
                data = json.loads(archive.read("manifest.json"))
                self.assertEqual(data["controls"]["pack.start-button"]["profile_action"], "next")


if __name__ == "__main__":
    unittest.main()
