#!/usr/bin/env python3
"""Generate compact, lazy-loadable assets for the editor and browser theme picker."""
import argparse
import base64
from io import BytesIO
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

from build_alternate_packs import THEMES as EARLY, package_one, runtime_data
from build_requested_styles import THEMES as RETRO, renderer
from build_creator_template import TEMPLATE, neutral_art

HERE = Path(__file__).resolve().parent
ALL = RETRO + EARLY + (TEMPLATE,)


def webp(url):
    info, data = url.split(",", 1)
    with Image.open(BytesIO(base64.b64decode(data))) as im:
        buffer = BytesIO()
        im.convert("RGB").save(buffer, "WEBP", quality=88, method=6)
    return "data:image/webp;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def catalog_entry(theme, build, destination):
    project = json.loads((build / "design.json").read_text())
    audio = build / "editable-art" / "audio-options.png"
    audio_url = "data:image/png;base64," + base64.b64encode(audio.read_bytes()).decode("ascii")
    rendered = runtime_data(build / "approved-assets.js")
    bundle = {
        "version": 1,
        "images": {key: webp(url) for key, url in rendered["images"].items()},
        "themeArt": {key: webp(url) for key, url in project["themeArt"].items()},
        "audioOptions": webp(audio_url),
    }
    # Classic script supports the ZIP's file:// editor as well as hosted pages.
    destination.mkdir(parents=True, exist_ok=True)
    registration = json.dumps(bundle, separators=(",", ":"), ensure_ascii=True)
    (destination / f"theme-{theme.name}.js").write_text(
        f"/* Generated visual assets only. */\nProtonLinkThemes.register({json.dumps(theme.name)},{registration});\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=HERE.parents[1] / "simulator")
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--chromium")
    parser.add_argument("--theme", choices=[t.name for t in ALL], action="append")
    parser.add_argument("--reuse", action="store_true", help="Reuse previous rendered kit outputs")
    args = parser.parse_args()
    design = json.loads((HERE / "design.json").read_text())
    themes = [t for t in ALL if not args.theme or t.name in args.theme]
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=args.chromium)
        retro = renderer(browser)
        for theme in themes:
            build = args.work / theme.name
            if not args.reuse:
                art = retro if theme in RETRO else neutral_art if theme == TEMPLATE else None
                package_one(theme, args.work.resolve(), browser, args.chromium, design, artwork=art)
            catalog_entry(theme, build, args.out)
        browser.close()


if __name__ == "__main__":
    main()
