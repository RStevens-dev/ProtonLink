#!/usr/bin/env python3
"""Draw original artwork for the approved, fixed ProtonLink touch layout."""
import argparse
import base64
from dataclasses import dataclass
from html import escape
import json
from pathlib import Path
import subprocess
import sys

from playwright.sync_api import sync_playwright
from zipfile import ZIP_DEFLATED, ZipFile

from theme_kit import SCREENS, slug

HERE = Path(__file__).resolve().parent
W, H = 410, 502


@dataclass(frozen=True)
class Theme:
    name: str
    title: str
    code: str
    subtitle: str
    top: str
    base: str
    frame: str
    edge: str
    accent: str
    ink: str


THEMES = (
    Theme("transit-dispatch", "Transit Dispatch", "NY / TD-84", "SUPERNATURAL RESPONSE DIV.",
          "#254845", "#0a2224", "#25454c", "#80ab9e", "#ffcf72", "#fff1cc"),
    Theme("cryogenic-response", "Cryogenic Response", "CR / FE-24", "LOW-TEMPERATURE RESPONSE",
          "#28405f", "#0b1429", "#182744", "#78afdb", "#92def2", "#e8f6fc"),
    Theme("containment-forge", "Containment Forge", "CF / MK-89", "CONTAINMENT ENGINEERING",
          "#65382d", "#241414", "#3a282c", "#af7e67", "#ffae78", "#ffede0"),
)


class Art:
    def __init__(self, t):
        self.t = t
        self.els = [f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<title>{t.title} / ProtonLink</title>
<defs>
  <linearGradient id="case" x2=".75" y2="1"><stop stop-color="{t.top}"/><stop offset="1" stop-color="{t.base}"/></linearGradient>
  <linearGradient id="plate" x2="0" y2="1"><stop stop-color="{t.frame}"/><stop offset=".52" stop-color="{t.top}"/><stop offset="1" stop-color="{t.base}"/></linearGradient>
  <linearGradient id="glass" x2="0" y2="1"><stop stop-color="#091918"/><stop offset="1" stop-color="#030d0c"/></linearGradient>
  <pattern id="grid" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0,9 V0 H9" fill="none" stroke="{t.edge}" stroke-opacity=".18"/></pattern>
</defs>''']

    def add(self, xml):
        self.els.append(xml)

    def group(self, name):
        self.add(f'<g id="{name}">')

    def end(self):
        self.add('</g>')

    def rect(self, x, y, w, h, fill, stroke="none", radius=0, weight=1, opacity=1):
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" '
                 f'fill="{fill}" stroke="{stroke}" stroke-width="{weight}" opacity="{opacity}"/>')

    def path(self, d, fill="none", stroke="none", weight=1, opacity=1):
        self.add(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}" opacity="{opacity}"/>')

    def dot(self, x, y, r, fill, stroke="none", weight=1, opacity=1):
        self.add(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" '
                 f'stroke-width="{weight}" opacity="{opacity}"/>')

    def text(self, x, y, content, size=16, color=None, *, left=False, spacing=1):
        self.add(f'<text x="{x}" y="{y}" fill="{color or self.t.ink}" '
                 f'text-anchor="{"start" if left else "middle"}" font-family="monospace" '
                 f'font-size="{size}" font-weight="700" letter-spacing="{spacing}">{escape(content)}</text>')

    def line(self, x, y, X, Y, color=None, weight=1, opacity=1):
        self.path(f'M{x} {y} L{X} {Y}', stroke=color or self.t.edge, weight=weight, opacity=opacity)

    def bezel(self, section):
        t = self.t
        self.group("enclosure")
        self.rect(0, 0, W, H, "#050709")
        self.rect(4, 4, 402, 494, "url(#case)", t.edge, 46, 3)
        self.rect(11, 11, 388, 480, "none", t.base, 39, 2)
        self.rect(15, 15, 380, 472, "none", t.edge, 36, 1, .58)
        if t.name == "transit-dispatch":
            self.path("M17 126 H28 V369 L42 383 H368 L382 369 V126 H393", stroke=t.edge, weight=3, opacity=.35)
            for x in (20, 386):
                for y in range(139, 379, 7):
                    self.rect(x, y, 4, 3, t.accent, opacity=.48)
            for x in range(46, 365, 22):
                self.line(x, 478, x+8, 478, t.accent, 2, .62)
        elif t.name == "cryogenic-response":
            self.path("M16 206 L39 179 L24 145 L40 114 M394 206 L371 179 L386 145 L370 114"
                      "M13 367 L40 388 L30 411 L51 445 M397 367 L370 388 L380 411 L359 445",
                      stroke=t.accent, weight=1.6, opacity=.65)
            self.path("M40 110 H370 L387 127 M23 127 L40 110 M39 466 L56 481 H355 L371 466",
                      stroke=t.edge, weight=1, opacity=.69)
            for x in (25, 385):
                for y in (224, 237, 250, 263, 276, 289):
                    self.path(f"M{x-4} {y} h8 l-4 6 Z", t.edge, opacity=.60)
        else:
            self.path("M16 148 H31 V366 H16 M394 148 H379 V366 H394", stroke=t.edge, weight=3, opacity=.56)
            for x in (21, 383):
                for y in range(164, 356, 15):
                    self.rect(x, y, 6, 9, "#160e11", t.edge, 2)
            self.path("M28 472 L49 486 H361 L382 472", stroke=t.accent, weight=2, opacity=.77)
        for x, y in ((32, 73), (378, 73), (32, 403), (378, 403)):
            self.dot(x, y, 4, t.base, t.edge)
            self.line(x-2, y+2, x+2, y-2, t.accent, 1)
        self.end()
        self.group("instrument-header")
        self.panel(24, 23, 78, 39)
        self.text(63, 48, t.code, 9, t.accent, spacing=.35)
        # Runtime overlays station or watch status in this unchanged region.
        self.rect(108, 23, 274, 41, "#040904", t.edge, 6)
        self.end()
        if section:
            self.text(205, 103, section, 18, t.accent, spacing=1.8)

    def panel(self, x, y, w, h, status=None, active=False):
        t = self.t
        stroke = status or (t.accent if active else t.edge)
        if t.name == "cryogenic-response":
            cut = min(13, w/5, h/5)
            self.path(f"M{x+cut} {y} H{x+w} V{y+h-cut} L{x+w-cut} {y+h} H{x} V{y+cut} Z",
                      "url(#plate)", stroke, 1.75)
            self.path(f"M{x+5} {y+cut+2} L{x+cut+2} {y+5} H{x+w-12}",
                      stroke=t.ink, opacity=.52)
            self.line(x+10, y+h-7, x+w-14, y+h-7, stroke, 2, .63)
        else:
            r = 6 if t.name == "transit-dispatch" else 12
            self.rect(x, y, w, h, "url(#plate)", stroke, r, 1.9)
            self.rect(x+3, y+3, w-6, h-6, "none", t.ink, max(2, r-2), 1, .22)
            if t.name == "transit-dispatch":
                self.rect(x+6, y+7, 3, h-14, stroke, radius=1)
            else:
                for px in (x+8, x+w-8):
                    self.dot(px, y+8, 2.5, t.base, stroke)
                    self.dot(px, y+h-8, 2.5, t.base, stroke)

    def glass(self, x, y, w, h):
        self.rect(x, y, w, h, "url(#glass)", self.t.edge, 7, 1.4)
        self.rect(x+6, y+6, w-12, h-12, "url(#grid)", radius=3, opacity=.52)

    def plate(self, box, name, status=None, active=False, size=14):
        x, y, w, h = box
        self.panel(x, y, w, h, status, active)
        if name:
            self.text(x+w/2, y+h/2+size*.34, name, size, spacing=.55)

    def instrument(self, x, y, r):
        t = self.t
        self.dot(x, y, r, t.base, t.edge, 1.8)
        self.dot(x, y, r*.82, "url(#grid)", t.edge)
        if t.name == "transit-dispatch":
            # Transit map traced as an original field instrument.
            for dx, dy in ((-1, -1), (1, 1), (-1, 1)):
                self.path(f"M{x+dx*r*.68} {y} L{x+dx*r*.33} {y} L{x} {y+dy*r*.36} "
                          f"L{x-dx*r*.32} {y+dy*r*.36} L{x-dx*r*.61} {y+dy*r*.60}",
                          stroke=t.accent if dx == dy else t.edge, weight=max(1, r*.055))
            self.dot(x, y, r*.13, t.ink, t.accent, 2)
            self.dot(x, y, r*.055, t.base)
        elif t.name == "cryogenic-response":
            for a in range(0, 360, 60):
                self.add(f'<g transform="rotate({a} {x} {y})">')
                self.path(f"M{x} {y-r*.73} L{x-r*.17} {y-r*.30} L{x} {y-r*.10} "
                          f"L{x+r*.17} {y-r*.30} Z", t.edge, t.accent, 1, .78)
                self.end()
            self.path(f"M{x} {y-r*.22} l{r*.22} {r*.22} l{-r*.22} {r*.22} "
                      f"l{-r*.22} {-r*.22} Z", t.ink, t.accent, 1.5)
        else:
            for a in range(0, 360, 45):
                self.add(f'<g transform="rotate({a} {x} {y})">')
                self.path(f"M{x-0.09*r} {y-.76*r} H{x+.09*r} L{x+.19*r} {y-.28*r} "
                          f"H{x-.19*r} Z", t.accent, t.edge, 1, .80)
                self.end()
            self.dot(x, y, r*.25, t.base, t.accent, 2)
            self.dot(x, y, r*.10, t.ink)

    def render(self):
        return "\n".join(self.els + ['</svg>\n'])


def bounds(e):
    return tuple(e[k] for k in ("x","y","w","h"))


def page_art(theme, name, items, art_class=Art):
    a = art_class(theme)
    labels = {"Pack": "", "Music": "", "Stream": "", "Field Lock": "FIELD LOCK",
              "Audio": "AUDIO MIXER", "More": "EQUIPMENT", "Sensors": "SENSORS",
              "Power": "POWER & SYSTEM", "Audio Options": "AUDIO OPTIONS"}
    a.bezel(labels[name])
    if name == "Field Lock" and hasattr(a, "field_lock"):
        a.field_lock()
    elif name == "Field Lock":
        a.group("field-lock-mark")
        a.text(205, 127, theme.subtitle, 9, theme.edge, spacing=1.15)
        a.instrument(205, 185, 48)
        # Original skin around the fixed, text-labeled unlock target.
        a.panel(95, 239, 220, 230, active=True)
        a.dot(205, 350, 85, theme.base, theme.edge, 3)
        a.dot(205, 350, 77, "url(#grid)", theme.accent, 1)
        a.rect(193, 319, 24, 18, theme.accent, radius=4)
        a.path("M198 320 V314 A7 7 0 0 1 212 314 V320", stroke=theme.accent, weight=3)
        a.dot(205, 328, 2.5, theme.base)
        a.text(205, 362, "HOLD TO UNLOCK", 15, theme.ink, spacing=.75)
        a.text(205, 385, "2.0 SEC", 10, theme.accent)
        a.end()
    elif name == "Pack":
        a.glass(131, 78, 249, 107)
        a.instrument(78, 131, 40)
        a.text(78, 185, "PACK", 9, theme.accent)
    elif name == "Audio":
        for e in items:
            if e.get("sliderChannel"):
                x, y, w, h = bounds(e)
                a.glass(x-6, y-4, w+9, h+7)
        a.text(205, 127, "THREE-CHANNEL MIXER", 9, theme.edge)
    elif name == "Music":
        # Leave the fixed runtime controls/readout clear; the exporter adds plates.
        for x, y, w, h in ((38,82,334,49),(41,143,326,96),(32,251,344,77)):
            a.glass(x-5,y-5,w+10,h+10)
    elif name == "Stream":
        a.glass(119, 75, 269, 48)
        a.instrument(77, 99, 20)
    elif name == "Power":
        a.instrument(77, 181, 36)
        a.instrument(77, 295, 29)
        for e in items:
            if e.get("binding"):
                x, y, w, h = bounds(e)
                a.glass(x-3, y, w+2, h)
    elif name == "Sensors":
        for e in items:
            if e.get("binding"):
                a.glass(*bounds(e))
    elif name == "Audio Options":
        for x,y,w,h,label in ((36,130,165,71,"CONVENTION"),(208,130,165,71,"INDOOR"),
                              (36,209,165,70,"PARADE"),(208,209,165,70,"QUIET"),
                              (36,286,337,50,"50% AUDIO REDUCTION"),(36,343,338,51,"‹ BACK TO MIXER")):
            a.plate((x,y,w,h), label, "#eebb6e" if "50%" in label else None, size=15)
        for i,label in enumerate(("PACK","AUDIO","MUSIC","MORE")):
            a.plate((38+86*i,420,82,51),label,active=label=="AUDIO",size=13)

    a.group("fixed-control-artwork")
    for e in items:
        action, target = e.get("action"), e.get("target")
        box = bounds(e)
        if action in ("start", "stop", "vent"):
            status = {"start":"#65d797","stop":"#f7887a","vent":"#ffc469"}[action]
            a.plate(box, "", status)
            x,y,w,h=box
            a.dot(x+w*.5,y+17,4,status)
            a.text(x+w*.5,y+h*.63,action.upper(),25,theme.ink,spacing=2.4)
        elif action and action.startswith("stream_"):
            a.plate(box, "", active=False)
        elif e.get("sliderLink"):
            a.plate(box,e["text"],size=21)
        elif name=="Music" and target=="Library":
            a.plate(box,"TRACK LIST",size=17)
        elif name=="More" and target in {"Legacy","About"}:
            a.plate(box,"")
        elif name=="More" and target=="Settings":
            a.plate(box,"SETUP",size=17)
        elif name in {"Power","Sensors"} and target in {"Power","System","Sensors"} and box[2]<100:
            a.plate(box,"‹" if box[0]<200 else "›", size=22)
        elif target:
            active = target == {"Pack":"Pack","Audio":"Audio","Music":"Music"}.get(name,"More")
            a.plate(box,target.upper(),active=active,size=13 if box[2]<95 else 17)
    a.end()
    return a.render()


def rasterize(page, svg, path):
    page.set_content("<style>html,body{margin:0}</style>"+svg)
    page.evaluate("() => document.fonts.ready")
    page.locator("svg").screenshot(path=path, animations="disabled")


def runtime_data(path):
    return json.loads(path.read_text().split("export const approvedAssets = ", 1)[1].strip()[:-1])


def verify_runtime_geometry(target):
    approved = runtime_data(HERE.parents[1] / "simulator" / "approved-assets.js")
    rendered = runtime_data(target)
    for field in ("version", "width", "height", "pack", "geometry"):
        if rendered[field] != approved[field]:
            raise ValueError(f"Alternate pack changed approved runtime geometry: {field}")
    if rendered["images"].keys() != approved["images"].keys():
        raise ValueError("Alternate pack changed the runtime asset names")


def package_one(theme, out, browser, chromium, design, artwork=None):
    target = out / theme.name
    art = target / "editable-art"
    art.mkdir(parents=True, exist_ok=True)
    design = json.loads(json.dumps(design))
    design["themeArt"] = {}
    screens = {screen["name"]: screen["els"] for screen in design["screens"]}
    page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
    for name in (*SCREENS, "Audio Options"):
        key = slug(name)
        items = screens.get(name, [])
        if artwork:
            svg, render_svg = artwork(theme, name, items, art)
        else:
            svg = render_svg = page_art(theme, name, items)
        png = art / (key+".png")
        (art / (key+".svg")).write_text(svg, encoding="utf-8")
        rasterize(page, render_svg, png)
        if name in SCREENS:
            design["themeArt"][key] = "data:image/png;base64," + base64.b64encode(png.read_bytes()).decode()
    page.close()
    project = target / "design.json"
    project.write_text(json.dumps(design, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    review = target / "review.zip"
    audio = art / "audio-options.png"
    args = [sys.executable, str(HERE / "export_pack.py"), "--project", str(project),
            "--audio-options", str(audio), "--out", str(target / "generated"),
            "--browser-out", str(target / "approved-assets.js"), "--review-zip", str(review)]
    if chromium:
        args += ["--chromium", chromium]
    subprocess.run(args, check=True)
    verify_runtime_geometry(target / "approved-assets.js")
    pack = out / f"protonlink-visuals-{theme.name}.zip"
    with ZipFile(review) as original, ZipFile(pack, "w", compression=ZIP_DEFLATED) as zip_out:
        for info in original.infolist():
            if info.filename != "manifest.json":
                zip_out.writestr(info, original.read(info))
        manifest = json.loads(original.read("manifest.json"))
        manifest["theme"] = {"id": theme.name, "title": theme.title}
        manifest["swap_in"] = {
            "browser": "swap-in/browser/approved-assets.js",
            "native": ["swap-in/native/pl_pack_assets.h", "swap-in/native/pl_approved_assets.h"],
        }
        zip_out.writestr("manifest.json", json.dumps(manifest, indent=2)+"\n")
        zip_out.write(target / "approved-assets.js", manifest["swap_in"]["browser"])
        for header in manifest["swap_in"]["native"]:
            zip_out.write(target / "generated" / Path(header).name, header)
        for path in sorted(art.glob("*.svg")):
            zip_out.write(path, "source/editable-art/" + path.name)
        for path in sorted((art / "base").glob("*.png")):
            zip_out.write(path, "source/editable-art/base/" + path.name)
        zip_out.writestr("SWAP-IN.txt",
                         f"{theme.title} | original ProtonLink artwork\n\n"
                         "Open source/visual-editor.html, then load source/design.json.\n"
                         "Quick swap: copy swap-in/browser/approved-assets.js over simulator/approved-assets.js.\n"
                         "Serve the simulator locally and reload. For the native build, copy both files\n"
                         "from swap-in/native/ to firmware/main/generated/ before rebuilding.\n"
                         "These assets are not firmware images. Nothing in this pack writes to GPStar.\n\n"
                         "To regenerate from the editable source, see README.md and pass:\n"
                         "  --project <this folder>/source/design.json\n"
                         "  --audio-options <this folder>/source/artwork/audio-options.png\n"
                         "Edit the SVG masters in source/editable-art; render to 410 × 502 PNG\n"
                         "before replacing screen art in the editor. Keep all named controls.\n")
    return pack


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--chromium", help="Use an installed Chromium executable")
    parser.add_argument("--theme", choices=[t.name for t in THEMES], help="Build only this pack")
    args = parser.parse_args()
    out = args.out.resolve()
    source = json.loads((HERE / "design.json").read_text())
    themes = tuple(t for t in THEMES if args.theme in (None, t.name))
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=args.chromium)
        packs = [package_one(t, out, browser, args.chromium, source) for t in themes]
        browser.close()
    for p in packs:
        print(p.name)


if __name__ == "__main__":
    main()
