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
        ):
            with self.subTest(buttons=buttons):
                with self.assertRaises(ValueError):
                    parse_native_profile(profile(*buttons))

    def test_accepts_supported_non_pack_profiles(self):
        slots = parse_native_profile(profile({"slot": "music.next", "action": "start"}))
        self.assertEqual(slots["music.next"]["action"], "start")

    def test_explicit_profile_exports_fixed_slots_and_state_art(self):
        editor = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            source = path / "buttons.json"
            controls_json = profile(
                {"slot": "pack.start", "picture": picture(), "action": "next"},
                {"slot": "pack.stop", "action": "stream_slime"},
                {"slot": "music.next", "action": "start"},
                {"slot": "music.music_stop", "action": "repeat_toggle"},
                {"slot": "music.previous", "action": "volume_music_down"},
                {"slot": "music.shuffle", "action": "volume_effects_down"},
                {"slot": "audio.master.up", "action": "previous", "picture": picture()},
                {"slot": "stream.slime", "action": "stop", "picture": picture()},
            )
            # Button compilation reads the nested typed profile, not the editable source.
            source.write_text(json.dumps({
                "format": "protonlink-workshop", "version": 1,
                "project": {"version": 1, "width": 410, "height": 502, "screens": []},
                "buttonProfile": json.loads(controls_json),
            }))
            out, kit = path / "assets", path / "review.zip"
            args = [sys.executable, str(editor / "export_pack.py"), "--button-profile", str(source),
                    "--out", str(out), "--review-zip", str(kit)]
            if os.environ.get("PROTONLINK_TEST_CHROMIUM"):
                args += ["--chromium", os.environ["PROTONLINK_TEST_CHROMIUM"]]
            process = subprocess.run(args, capture_output=True, text=True)
            self.assertEqual(process.returncode, 0, process.stderr)
            self.assertIn("pl_pack_picture_custom[PL_PACK_BUTTON_COUNT] = {1, 0, 0};",
                          (out / "pl_pack_assets.h").read_text())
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
            native = json.loads((out / "native-profile-manifest.json").read_text())["slots"]
            self.assertEqual(native["music.next"]["rect"], [298,254,77,70])
            self.assertEqual(native["music.shuffle"]["rect"], [261,81,108,50])
            self.assertEqual(native["music.next"]["hold_ms"], 1000)
            self.assertEqual(native["audio.master.up"]["hold_ms"], 0)
            self.assertTrue(native["stream.slime"]["custom_picture"])
            other = (out / "pl_button_profile_assets.h").read_text()
            self.assertIn("[PL_SLOT_MUSIC_NEXT] = PL_BIND_START", other)
            self.assertIn("[PL_SLOT_MUSIC_MUSIC_STOP] = PL_BIND_REPEAT_TOGGLE", other)
            self.assertIn("[PL_SLOT_MUSIC_PREVIOUS] = PL_BIND_VOLUME_MUSIC_DOWN", other)
            self.assertIn("[PL_SLOT_MUSIC_SHUFFLE] = PL_BIND_VOLUME_EFFECTS_DOWN", other)
            self.assertIn("[PL_SLOT_AUDIO_MASTER_UP] = &pl_custom_audio_master_up", other)
            self.assertIn("[PL_SLOT_STREAM_SLIME] = PL_BIND_STOP", other)
            with Image.open(out / "profile-audio-master-up.png") as image:
                self.assertEqual(image.size, tuple(native["audio.master.up"]["rect"][2:]))
                self.assertEqual(image.getpixel((image.width//2,image.height//2)), (247,19,160))
            with ZipFile(kit) as archive:
                self.assertEqual(archive.read("source/button-profile.json"), source.read_bytes())
                data = json.loads(archive.read("manifest.json"))
                self.assertEqual(data["controls"]["pack.start-button"]["profile_action"], "next")
                self.assertEqual(data["pack_state_proof"], "proofs/pack-control-states.png")
                with Image.open(io.BytesIO(archive.read(data["pack_state_proof"]))) as sheet:
                    self.assertEqual(sheet.size,(665,610))
                    frames=set()
                    for i in range(5):
                        x,y=12+218*(i%3),32+280*(i//3)
                        frames.add(sheet.crop((x,y,x+205,y+251)).tobytes())
                    self.assertEqual(len(frames),5,"The sheet must contain each actual rendered state")


if __name__ == "__main__":
    unittest.main()
