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

from native_button_profile import KNOWN_SLOTS, parse_native_profile
from export_pack import NATIVE_EXTRA_IMAGE_BUDGET, image_storage_bytes, indexed_raster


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
            [{"slot": "pack.start", "action": "next", "fit": "cover"}],
            [{"slot": "pack.start", "picture": picture(), "fit": "stretch"}],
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
                {"slot": "music.play_pause", "action": "sound_theme_1989"},
                {"slot": "music.shuffle", "action": "volume_effects_down"},
                {"slot": "audio.master.up", "action": "previous", "picture": picture((17,99)), "fit":"cover"},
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
            self.assertIn("[PL_SLOT_MUSIC_PLAY_PAUSE] = PL_BIND_SOUND_THEME_1989", other)
            self.assertEqual(native["music.play_pause"]["hold_ms"], 0)
            self.assertIn("[PL_SLOT_MUSIC_SHUFFLE] = PL_BIND_VOLUME_EFFECTS_DOWN", other)
            self.assertIn("[PL_SLOT_AUDIO_MASTER_UP] = &pl_custom_audio_master_up", other)
            self.assertIn("[PL_SLOT_STREAM_SLIME] = PL_BIND_STOP", other)
            with Image.open(out / "profile-audio-master-up.png") as image:
                self.assertEqual(image.size, tuple(native["audio.master.up"]["rect"][2:]))
                self.assertEqual(image.getpixel((image.width//2,image.height//2)), (247,19,160))
                self.assertEqual(image.getpixel((0,0)), (247,19,160))
                self.assertEqual(native["audio.master.up"]["fit"], "cover")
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

    def test_indexed4_packs_odd_width_without_spilling_into_the_next_row(self):
        image=Image.new("RGB",(3,2))
        pixels=[(255,0,0),(0,255,0),(0,0,255),(19,23,31),(240,157,55),(61,119,200)]
        image.putdata(pixels)
        stride,data,proof=indexed_raster(image,4)
        self.assertEqual(stride,2)
        self.assertEqual(len(data),64+2*2)
        decoded=[]
        for y in range(2):
            for x in range(3):
                byte=data[64+y*stride+x//2]
                index=(byte>>4) if x%2==0 else (byte&15)
                blue,green,red,alpha=data[4*index:4*index+4]
                self.assertEqual(alpha,255)
                decoded.append((red,green,blue))
        self.assertEqual(decoded,list(proof.getdata()))
        self.assertEqual(decoded,pixels)

    def test_full_profile_is_budgeted_without_renaming_or_resizing_buttons(self):
        editor=Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)
            source=path/"maximum-art.json"
            art=picture((153,271))
            source.write_bytes(profile(*(dict(slot=slot,picture=art) for slot in sorted(KNOWN_SLOTS))))
            out=path/"rendered"
            args=[sys.executable,str(editor/"export_pack.py"),"--button-profile",str(source),"--out",str(out)]
            if os.environ.get("PROTONLINK_TEST_CHROMIUM"):
                args+=["--chromium",os.environ["PROTONLINK_TEST_CHROMIUM"]]
            process=subprocess.run(args,capture_output=True,text=True)
            self.assertEqual(process.returncode,0,process.stderr)
            manifest=json.loads((out/"native-profile-manifest.json").read_text())
            self.assertEqual(set(manifest["slots"]),KNOWN_SLOTS)
            self.assertLessEqual(manifest["additional_picture_bytes"],NATIVE_EXTRA_IMAGE_BUDGET)
            self.assertGreater(manifest["compact_picture_count"],0)
            self.assertIn("compact palettes",process.stdout)
            calculated=0
            kinds=set()
            for slot,entry in manifest["slots"].items():
                self.assertTrue(entry["custom_picture"])
                if slot.startswith("pack."):
                    self.assertNotIn("picture_bytes",entry)  # part of fixed Pack images
                    continue
                filename="profile-"+slot.replace(".","-").replace("_","-")+".png"
                self.assertEqual(entry["picture_file"],filename)
                with Image.open(out/filename) as image:
                    self.assertEqual(image.size,tuple(entry["rect"][2:]))
                    calculated+=image_storage_bytes(image,entry["picture_format"])
                kinds.add(entry["picture_format"])
            self.assertIn("I4",kinds)
            self.assertEqual(calculated,manifest["additional_picture_bytes"])
            self.assertIn("LV_COLOR_FORMAT_I4",(out/"pl_button_profile_assets.h").read_text())


if __name__ == "__main__":
    unittest.main()
