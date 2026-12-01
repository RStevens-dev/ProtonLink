#!/usr/bin/env python3
"""Render the actual editor DOM into native LVGL 9 RGB565 assets (Pack pilot)."""
import argparse
import hashlib
import io
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
W, H = 410, 502
ACTIONS = ("start", "stop", "vent")
DESTINATIONS = ("Pack", "Audio", "Music", "More")
BINDINGS = ("watch_status", "pack_status")


def rect(e):
    v = tuple(e[k] for k in ("x", "y", "w", "h"))
    if any(type(n) is not int for n in v):
        raise ValueError("Geometry must use integer pixels")
    x, y, w, h = v
    if min(x, y) < 0 or min(w, h) <= 0 or x+w > W or y+h > H:
        raise ValueError(f"Out of bounds: {e['id']} {v}")
    return v


def overlap(a, b):
    x, y, w, h = rect(a)
    X, Y, W_, H_ = rect(b)
    return x < X+W_ and X < x+w and y < Y+H_ and Y < y+h


def unique(items, key, value):
    matches = [e for e in items if e.get(key) == value and e.get("visible", True)]
    if len(matches) != 1:
        raise ValueError(f"Pack requires exactly one visible {key}={value}")
    return matches[0]


def rgb565(im):
    out = bytearray()
    for r, g, b in im.convert("RGB").getdata():
        v = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
        out.extend((v & 255, v >> 8))
    return bytes(out)


def descriptor(name, im):
    w, h = im.size
    data = rgb565(im)
    rows = ["    " + ",".join(f"0x{x:02x}" for x in data[i:i+24]) + ","
            for i in range(0, len(data), 24)]
    return (f"static const uint8_t {name}_data[] __attribute__((aligned(4))) = {{\n"
            + "\n".join(rows) + "\n};\n"
            + f"static const lv_image_dsc_t {name} = {{\n"
            + f"    .header = {{ .magic=LV_IMAGE_HEADER_MAGIC, .cf=LV_COLOR_FORMAT_RGB565, .w={w}, .h={h}, .stride={w*2} }},\n"
            + f"    .data_size=sizeof({name}_data), .data={name}_data\n}};\n")


def crop(im, e):
    x, y, w, h = rect(e)
    return im.crop((x, y, x+w, y+h))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", type=Path, help="Saved editor JSON; default uses built-in design")
    ap.add_argument("--out", type=Path, default=ROOT/"firmware/main/generated")
    ap.add_argument("--chromium", help="Optional installed Chromium executable")
    args = ap.parse_args()
    canonical = ROOT/"tools/visual-editor/design.json"
    if args.project is None and canonical.is_file():
        args.project = canonical
    args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=args.chromium)
        page = browser.new_page(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
        page.set_content((ROOT/"tools/visual-editor/index.html").read_text(encoding="utf-8"), wait_until="load")
        if args.project:
            design = json.loads(args.project.read_text())
            if (design.get("width"), design.get("height"), design.get("version")) != (W,H,1):
                raise ValueError("Expected editor v1 project at 410 x 502")
            page.evaluate("p => {project=p; screen='Pack'; selected=null; render();}", design)
        design = page.evaluate("() => JSON.parse(JSON.stringify(project))")
        pack = [s for s in design["screens"] if s["name"] == "Pack"]
        if len(pack) != 1:
            raise ValueError("Expected one Pack screen")
        items = pack[0]["els"]
        for e in items:
            rect(e)
        # The presentation cannot weaken the compiled command guard.
        commands = [unique(items, "action", a) for a in ACTIONS]
        nav = [unique(items, "target", d) for d in DESTINATIONS]
        live = [unique(items, "binding", b) for b in BINDINGS]
        for e in commands:
            if e["type"] != "button" or e["hold"] != 1000 or e.get("target"):
                raise ValueError("Pack commands must be buttons with a 1000 ms hold")
        for e in nav:
            if e["type"] != "button" or e.get("action") or e.get("hold"):
                raise ValueError("Dock buttons must navigate only")
        regions = commands + nav + live
        if len({e["id"] for e in items}) != len(items):
            raise ValueError("Duplicate element IDs")
        for i, e in enumerate(regions):
            for f in regions[i+1:]:
                if overlap(e, f):
                    raise ValueError(f"Overlapping bound regions: {e['id']} / {f['id']}")
        for e in commands + nav:
            if min(e["w"], e["h"]) < 48:
                raise ValueError("Touch target is smaller than 48 pixels")
        page.evaluate("""() => {
            screen='Pack'; selected=null; preview=true; grid=false; safe=false; render();
            document.getElementById('workspace').style.background='#000';
            document.getElementById('watch').style.boxShadow='none';
        }""")
        page.evaluate("() => document.fonts.ready")
        watch = page.locator("#watch")

        def capture():
            im = Image.open(io.BytesIO(watch.screenshot(animations="disabled"))).convert("RGB")
            if im.size != (W,H):
                raise ValueError(f"Unexpected render size {im.size}")
            return im

        preview = capture()
        preview.save(args.out/"pack-editor.png")
        # Strip demo telemetry from pixels but preserve the actual CRT and header surfaces.
        page.evaluate("""ids => {
            for(const id of ids) {
                const n=document.querySelector('[data-id="'+id+'"]');
                n.textContent='';
            }
        }""", [e["id"] for e in live])
        base = capture()
        base.save(args.out/"pack-background.png")
        out = ["/* Generated from the editor DOM; do not edit. */\n#pragma once\n#include \"lvgl.h\"\n",
               "typedef struct { uint16_t x,y,w,h; } pl_pack_rect_t;\n",
               descriptor("pl_pack_background", base)]
        manifest = {"version": 1, "width": W, "height": H, "screen": "Pack",
                    "background_sha256": hashlib.sha256(rgb565(base)).hexdigest(),
                    "controls": [], "bindings": []}
        for group, elements, names in (("command",commands,ACTIONS),("nav",nav,DESTINATIONS),("live",live,BINDINGS)):
            out.append(f"static const pl_pack_rect_t pl_pack_{group}_rects[] = {{\n")
            for e in elements:
                out.append("    {"+",".join(map(str,rect(e)))+"},\n")
            out.append("};\n")
            for e,name in zip(elements,names):
                info={"id":name,"element_id":e["id"],"rect":rect(e)}
                if group=="live":
                    manifest["bindings"].append(info)
                else:
                    info["hold_ms"]=e.get("hold",0)
                    manifest["controls"].append(info)
        for i,e in enumerate(commands):
            node=page.locator('[data-id="'+e["id"]+'"]')
            for state in ("normal","pressed","disabled"):
                node.evaluate("""(n,state)=>{
                    n.style.filter=state==='pressed'?'brightness(1.45)':state==='disabled'?'grayscale(1) brightness(.48)':'none';
                    const lamp=n.querySelector('.lamp');
                    if(lamp){lamp.style.background=state==='disabled'?'#343830':'#6cf46d';lamp.style.boxShadow=state==='disabled'?'none':'0 0 8px #6cf46d';}
                }""",state)
                im=crop(capture(),e)
                name=f"pl_pack_{ACTIONS[i]}_{state}"
                out.append(descriptor(name,im))
                im.save(args.out/(name+".png"))
            node.evaluate("""n=>{n.style.filter='none';const lamp=n.querySelector('.lamp');if(lamp){lamp.style.background='';lamp.style.boxShadow='';}}""")
        out.append("static const lv_image_dsc_t *const pl_pack_command_images[3][3] = {\n")
        for a in ACTIONS:
            out.append("    {"+",".join("&pl_pack_"+a+"_"+s for s in ("normal","pressed","disabled"))+"},\n")
        out.append("};\n")
        (args.out/"pl_pack_assets.h").write_text("".join(out))
        (args.out/"pack-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
        (args.out/"design.json").write_text(json.dumps(design,indent=2)+"\n")
        browser.close()
    print("Generated Pack background, 9 command-state assets, native header and manifest.")


if __name__ == "__main__":
    main()
