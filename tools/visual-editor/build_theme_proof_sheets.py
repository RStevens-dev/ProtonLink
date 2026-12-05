#!/usr/bin/env python3
"""Compare the checked-in simulator Pack artwork at identical sizes."""
import argparse
import base64
from io import BytesIO
import json
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SIM = ROOT / "simulator"


def presets():
    catalog = (SIM / "theme-catalog.js").read_text(encoding="utf-8")
    rows = re.findall(r'\{id:"([a-z0-9-]+)", label:"([^"]+)"\}', catalog)
    if not rows or rows[0][0] != "original" or len({key for key, _ in rows}) != len(rows):
        raise ValueError("Unrecognized theme catalog")
    return rows


def decode(url):
    with Image.open(BytesIO(base64.b64decode(url.split(",", 1)[1], validate=True))) as image:
        return image.convert("RGBA")


def frames():
    source = (SIM / "approved-assets.js").read_text(encoding="utf-8")
    original = json.loads(source.split("export const approvedAssets = ", 1)[1].strip().removesuffix(";"))
    for key, label in presets():
        if key == "original":
            images = original["images"]
        else:
            source = (SIM / f"theme-{key}.js").read_text(encoding="utf-8")
            prefix = f'ProtonLinkThemes.register("{key}",'
            images = json.loads(source.split(prefix, 1)[1].strip().removesuffix(");"))["images"]
        canvas = decode(images["pack-background"])
        if canvas.size != (410, 502):
            raise ValueError(f"Unexpected Pack dimensions for {key}")
        for action in ("start", "stop", "vent"):
            x, y, w, h = original["pack"]["controls"][action]
            sprite = decode(images[f"pl_pack_{action}_normal"])
            if sprite.size != (w, h):
                raise ValueError(f"Unexpected {action} dimensions for {key}")
            canvas.alpha_composite(sprite, (x, y))
        yield label, canvas


def proof_sheets(out):
    items = list(frames())
    out.mkdir(parents=True, exist_ok=True)
    paths = []
    pages = (len(items) + 3) // 4
    for page in range(pages):
        canvas = Image.new("RGB", (1120, 445), "#101918")
        draw = ImageDraw.Draw(canvas)
        font = ImageFont.load_default
        draw.text((26, 17), "PROTONLINK  /  THEME PROOF SHEET", fill="#e1f0e9", font=font(size=27))
        draw.text((27, 53), "PACK SCREEN  /  SAME GEOMETRY  /  NO LIVE TELEMETRY",
                  fill="#b8d1c7", font=font(size=15))
        draw.text((1094, 31), f"{page + 1:02d} / {pages:02d}", anchor="ra", fill="#b8d1c7", font=font(size=18))
        for index, (label, frame) in enumerate(items[page * 4 : page * 4 + 4]):
            x = 26 + index * 276
            draw.rounded_rectangle((x, 88, x + 241, 398), radius=9, fill="#202e2c", outline="#435950")
            pixels = frame.resize((238, 291), Image.Resampling.LANCZOS)
            canvas.paste(pixels, (x + 2, 98), pixels)
            draw.text((x + 120, 419), label, anchor="mm", fill="#f2f9f5", font=font(size=20))
        path = out / f"theme-proof-sheet-{page + 1:02d}.webp"
        canvas.save(path, "WEBP", lossless=True, method=6)
        paths.append(path)
    return paths


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "docs" / "images")
    args = parser.parse_args()
    for path in proof_sheets(args.out):
        print(path)
