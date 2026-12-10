import base64
from copy import deepcopy
import io
import json
from pathlib import Path
import unittest

from PIL import Image

from theme_kit import validate_theme


class ThemeValidationTests(unittest.TestCase):
    def setUp(self):
        self.source = json.loads(Path(__file__).with_name("design.json").read_text())
        self.theme = deepcopy(self.source)
        self.pack = next(s["els"] for s in self.theme["screens"] if s["name"] == "Pack")

    @staticmethod
    def png(width=410, height=502):
        buffer = io.BytesIO()
        Image.new("RGB", (width, height)).save(buffer, "PNG")
        return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")

    def test_palette_and_new_rasters_are_allowed(self):
        self.pack[0]["fg"] = "#0077ff"
        self.theme["themeArt"] = {"pack": self.png(), "field-lock": self.png()}
        validate_theme(self.theme, self.source)

    def test_bound_data_cannot_be_rethemed(self):
        control = next(e for e in self.pack if e.get("action") == "start")
        for field, value in (("hold", 0), ("x", control["x"]+1), ("action", "vent"),
                             ("visible", False)):
            old = control[field]
            with self.subTest(field=field):
                control[field] = value
                with self.assertRaisesRegex(ValueError, "Pack: a theme may not change"):
                    validate_theme(self.theme, self.source)
                control[field] = old

    def test_export_rejects_editor_only_geometry_without_reinterpreting_it(self):
        control = next(e for e in self.pack if e.get("action") == "start")
        bounds = {key:control[key] for key in ("x", "y", "w", "h")}
        control["touchBounds"] = {**bounds, "w":bounds["w"] + 1}
        with self.assertRaisesRegex(ValueError, "Editor-only"):
            validate_theme(self.theme, self.source)
        del control["touchBounds"]
        control["layoutOrigin"] = {"art":bounds,"touch":None}
        validate_theme(self.theme, self.source)
        control["y"] += 1
        with self.assertRaisesRegex(ValueError, "Reset original geometry"):
            validate_theme(self.theme, self.source)

    def test_export_rejects_dynamic_generation_visibility_on_approved_display(self):
        readout=next(e for e in self.pack if e.get("binding")=="pack_status")
        readout["rigVisibility"]="all"
        validate_theme(self.theme,self.source)
        for value in ("gpstar-i","gpstar-ii"):
            with self.subTest(value=value):
                readout["rigVisibility"]=value
                with self.assertRaisesRegex(ValueError,"generation display tags are Editor-only"):
                    validate_theme(self.theme,self.source)
                validate_theme(self.theme,self.source,allow_editor_rig_tags=True)

    def test_supporting_controls_stay_bound(self):
        field = next(s["els"] for s in self.theme["screens"] if s["name"] == "Field Lock")
        next(e for e in field if e.get("action") == "unlock")["hold"] = 10
        with self.assertRaisesRegex(ValueError, "Field Lock: a theme may not change"):
            validate_theme(self.theme, self.source)

    def test_bad_rasters_are_rejected(self):
        for art in ({"pack": self.png(400,502)}, {"pack": self.png().replace("image/png","image/webp")},
                    {"pack": "https://example.invalid/art.png"}, {"fake": self.png()}):
            with self.subTest(art=list(art)):
                self.theme["themeArt"] = art
                with self.assertRaises(ValueError):
                    validate_theme(self.theme, self.source)


if __name__ == "__main__":
    unittest.main()
