#!/usr/bin/env python3
"""Build Made in MS Paint, Slimed Style and an era-inspired digital watch."""
import argparse
import base64
from io import BytesIO
import json
from pathlib import Path
from random import Random

from PIL import Image
from playwright.sync_api import sync_playwright

from build_alternate_packs import Art, Theme, page_art, package_one
from theme_kit import slug

HERE = Path(__file__).resolve().parent
THEMES = (
    Theme("made-in-ms-paint", "Ghostbusters ’95", "GB95", "FIELD TERMINAL",
          "#c0c0c0", "#008080", "#dfdfdf", "#808080", "#000080", "#090909"),
    Theme("slimed-style", "Slimed Style", "ECTO", "CLASS V CONTACT",
          "#303928", "#10170c", "#2d3626", "#648735", "#a2e131", "#e5f9c2"),
    Theme("digital-field-84", "Digital Field '84", "PL-84", "QUARTZ / DIGITAL FIELD",
          "#414348", "#141619", "#393a3a", "#858985", "#a8b77a", "#eceee8"),
)


def stroke_box(a, x, y, w, h, fill, upper, lower, width=3):
    a.rect(x, y, w, h, fill)
    a.path(f"M{x} {y+h} V{y} H{x+w}", stroke=upper, weight=width)
    a.path(f"M{x+w} {y} V{y+h} H{x}", stroke=lower, weight=width)


PACK_SPRITE = (
    ".....SSSSSS..........",
    "....SAAAAAAS.........",
    "...SACCAAAAAS....DSD.",
    "...SABBAEEAAS....DSD.",
    "...SABBAAAAAS....DSD.",
    "...SABBAAAAASE...DSD.",
    "...SABBAAAAASDA..DSD.",
    "...SABBAAAAASDA..DSD.",
    "...SACCAAAADASDA.DSD.",
    "...SAAAAADDAAASDADSD.",
    "...SAAADDRDRDAASDASD.",
    "...SAADADDDADAS..DD..",
    "...SAADADDDADAS......",
    "...SAAADRDRDAS.......",
    "...SAAAADDAAS........",
    "....SSAAAAASS........",
    "......SSSSS..........",
)
NO_GHOST_SPRITE = (
    ".....RRRRRR.....",
    "...RR......RR...",
    "..RR..WWW...RR..",
    ".RR..WWWWW...RR.",
    ".R...WBWBW....R.",
    "R..WWWWWWWWW...R",
    "R.WWWWWWWWWWW..R",
    "R..WWWWWWWWW...R",
    "R...WWWWWWW....R",
    "R...WWWWWWW....R",
    "R....WWWWW.....R",
    ".R...WWWWW....R.",
    ".RR..WWW.....RR.",
    "..RR........RR..",
    "...RR......RR...",
    ".....RRRRRR.....",
)


class PaintArt(Art):
    """Ghostbusters field logistics interpreted as a Windows 95 utility."""

    def sprite(self, x, y, sprite, palette, px):
        width=len(sprite[0])*px
        height=len(sprite)*px
        ox,oy=int(x-width/2),int(y-height/2)
        self.add('<g shape-rendering="crispEdges">')
        for row,line in enumerate(sprite):
            for col,key in enumerate(line):
                if key != ".":
                    self.rect(ox+col*px,oy+row*px,px,px,palette[key])
        self.end()
        return ox,oy,width,height

    def no_ghost(self, x, y, px):
        ox,oy,w,h=self.sprite(x,y,NO_GHOST_SPRITE,{"R":"#cc2625","W":"#fff","B":"#222"},px)
        self.path(f"M{ox+3*px} {oy+3*px} L{ox+w-3*px} {oy+h-3*px}",
                  stroke="#cc2625",weight=2.25*px)

    def hazard(self, x, y, n):
        self.rect(x,y,n*10,8,"#222")
        for i in range(n):
            m=x+i*10
            self.path(f"M{m} {y+8} l5 -8 h5 l-5 8 Z","#f0c044")

    def bezel(self, section):
        self.rect(0, 0, 410, 502, "#008080")
        stroke_box(self, 8, 8, 394, 486, "#c0c0c0", "#fff", "#434343", 4)
        self.rect(19, 22, 83, 43, "#c0c0c0")
        self.no_ghost(39,43,2)
        self.text(60, 41, "GB95", 11, "#000080", left=True, spacing=0)
        self.text(60, 54, "NY HQ", 8, "#333", left=True, spacing=0)
        stroke_box(self, 107, 24, 274, 41, "#07110e", "#606060", "#fff", 2)
        # Keep the title strip above the unchanged live Pack and Stream cutouts.
        self.rect(19, 67, 372, 11, "#000080")
        self.text(25, 75, "GHOSTBUSTERS / "+(section or "FIELD TERMINAL"), 9,
                  "#fff", left=True, spacing=.15)
        for x,sign in ((349,"_"),(363,"□"),(377,"×")):
            stroke_box(self,x,68,9,8,"#c0c0c0","#fff","#404040",1)
            self.text(x+4.5,75,sign,7,"#000",spacing=0)
        self.path("M21 402 H389", stroke="#818181", weight=2)
        self.rect(22, 477, 365, 10, "#eee")
        self.text(28, 486, "ECTO FIELD SYSTEMS", 8, "#242424", left=True, spacing=.3)
        self.hazard(273,478,10)

    def panel(self, x, y, w, h, status=None, active=False):
        stroke_box(self, x+1, y+1, w-2, h-2, "#c0c0c0", "#fff", "#343434", 3)
        self.path(f"M{x+4} {y+h-4} V{y+4} H{x+w-4}", stroke="#f5f5f5", weight=1)
        self.path(f"M{x+w-4} {y+4} V{y+h-4} H{x+4}", stroke="#808080", weight=2)
        if status or active:
            self.rect(x+8, y+8, 5, h-16, status or "#000080")

    def glass(self, x, y, w, h):
        # The Pack link caption sits just below the main status readout.
        if (x, y, w, h) == (131, 78, 249, 107):
            h += 12
        stroke_box(self, x, y, w, h, "#0c1b17", "#515151", "#ffffff", 3)
        self.rect(x+5, y+5, w-10, h-10, "#07130c")

    def instrument(self, x, y, r):
        stroke_box(self, x-r, y-r, 2*r, 2*r, "#e9e8df", "#747474", "#fff", 2)
        for i in range(-2,3):
            self.line(x-r+4,y+i*r/4,x+r-4,y+i*r/4,"#a3a69c",.6,.55)
        px = max(2, int(r*2/24))
        self.sprite(x,y,PACK_SPRITE,{"R":"#e33732","S":"#767b84","A":"#22252a",
                                  "B":"#61cef2","C":"#176a99","D":"#494e51","E":"#d7ab33"},px)

    def field_lock(self):
        stroke_box(self, 44, 111, 323, 111, "#e9e8df", "#717171", "#fff", 3)
        self.instrument(144, 166, 39)
        self.text(252, 149, "PROTON PACK", 14, "#000080", spacing=0)
        self.text(252, 166, "GPSTAR ATTENUATOR", 9, "#262626", spacing=0)
        self.text(252, 189, "PACK CONTROL / GB95", 9, "#2b482c", spacing=0)
        self.panel(95, 244, 220, 223, active=True)
        self.rect(103, 252, 204, 26, "#000080")
        self.text(205, 269, "CONTAINMENT ACCESS", 13, "#fff", spacing=0)
        self.text(205, 315, "Hold to unlock", 19, "#000", spacing=0)
        self.text(205, 337, "Press and hold for 2 s", 11, "#333", spacing=0)
        self.hazard(135,362,14)
        self.no_ghost(205, 421, 2)


class LCDArt(Art):
    """Molded resin case, thin pinstripes and segmented quartz numerals."""

    def bezel(self, section):
        self.rect(0,0,410,502,"#101012")
        self.path("M0 61 L30 21 H379 L410 61 V449 L376 488 H35 L0 451 Z","#202227","#525559",3)
        self.path("M21 61 L48 35 H365 L390 61 V437 L367 468 H43 L21 437 Z",
                  "#141619","#8d9190",2)
        self.path("M28 69 L54 44 H355 L381 69 M28 425 L53 459 H359 L380 426",
                  stroke="#b9bbb3",weight=1)
        self.path("M23 82 H386 M23 411 H386",stroke="#325f9c",weight=3)
        self.path("M26 88 H383 M27 418 H383",stroke="#d44534",weight=1.4)
        # Keep markings restrained and leave the live status strip dark.
        self.text(63, 51, "PL-84", 15, "#eceee8", spacing=1.2)
        self.rect(107, 24, 274, 41, "#050d07", "#6a7661", 4)
        self.text(205, 108, section or "DIGITAL FIELD", 13, "#d9dfd4", spacing=1.7)
        self.text(204, 486, "QUARTZ   /   ALARM CHRONO   /   WR", 9, "#959e98", spacing=1.1)
        for x in (13,394):
            for y in (132,144,156,337,349,361):
                self.rect(x,y,4,7,"#505154",radius=1)
        for x in (29,377):
            for y in (71,438):
                self.dot(x,y,3.1,"#303132","#888a85")
                self.line(x-2,y,x+2,y,"#b9bbb3",1)

    def panel(self, x, y, w, h, status=None, active=False):
        self.path(f"M{x+7} {y+1} H{x+w-7} L{x+w-1} {y+7} V{y+h-7} "
                  f"L{x+w-7} {y+h-1} H{x+7} L{x+1} {y+h-7} V{y+7} Z",
                  "#282a2a", "#9b9f95" if active else "#5c6058", 2)
        self.rect(x+6,y+7,w-12,h-14,"none","#373b37",4)
        self.line(x+10,y+5,x+w-10,y+5,"#a4a89d",1,.63)
        if status:
            self.rect(x+11,y+9,9,3,status,radius=1)

    def glass(self, x, y, w, h):
        self.rect(x,y,w,h,"#111d12","#a6ab8e",5,2)
        self.rect(x+4,y+4,w-8,h-8,"#132618","#526450",3,1)
        self.rect(x+7,y+7,w-14,h-14,"#0a170e",radius=2)

    def instrument(self, x, y, r):
        self.rect(x-r,y-r,2*r,2*r,"#aeb99b","#c9d1ba",5,2)
        scale = max(.55, r/40)
        self.add(f'<g transform="translate({x-17*scale} {y-22*scale}) scale({scale})">')
        self.path("M2 6 L7 1 H20 L24 6 V34 L20 38 H6 L2 33 Z",
                  "#354735", "#25372b", 1.5)
        self.rect(7,6,4,15,"#bdc9ac")
        for cx,cy in ((10,26),(17,26),(10,33),(17,33)):
            self.rect(cx-1.3,cy-1.3,2.6,2.6,"#bdc9ac")
        self.path("M23 31 Q33 38 33 21 V10 M30 10 H35 V23 H30 Z",
                  stroke="#25372b",weight=1.6)
        self.end()
        self.text(x,y+r*.75,"GPSTAR",max(7,int(r/4)),"#25372b",spacing=.8)

    def segment(self, x, y, digit, size=1):
        coords=((4,0,23,4),(26,3,4,20),(26,26,4,20),(4,46,23,4),
                (0,26,4,20),(0,3,4,20),(4,23,23,4))
        lit={"8":{0,1,2,3,4,5,6},"4":{1,2,5,6}}[digit]
        for i,(dx,dy,w,h) in enumerate(coords):
            self.rect(x+dx*size,y+dy*size,w*size,h*size,
                      "#24362a" if i in lit else "#93a086",radius=size)

    def field_lock(self):
        self.text(205,133,"GPSTAR   /   FIELD LOCK",10,"#a8b4a7",spacing=1.4)
        self.panel(94,238,223,229,active=True)
        self.rect(107,252,197,196,"#aab69b","#899979",7,3)
        self.rect(114,259,183,183,"none","#c3cba9",4,1)
        self.text(205,281,"PROTON PACK CTRL",11,"#2f4032",spacing=1.4)
        self.segment(151,293,"8",1.6)
        self.segment(209,293,"4",1.6)
        self.text(205,395,"HOLD TO UNLOCK",15,"#223729",spacing=.6)
        self.text(205,419,"2.0 s  /  FIELD LOCK",10,"#334639",spacing=.4)


def slime_art(base_href, screen):
    """New editable ectoplasm decals laid around the original equipment face."""
    rng = Random("slimed-style:" + screen)
    parts = [f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
 width="410" height="502" viewBox="0 0 410 502">
<title>Slimed Style / {screen}</title>
<defs>
 <linearGradient id="ectoplasm" x2=".35" y2="1"><stop stop-color="#38591a"/>
 <stop offset=".28" stop-color="#6b970f"/><stop offset=".55" stop-color="#b5f62b"/>
 <stop offset=".76" stop-color="#6c9e1b"/><stop offset="1" stop-color="#284719"/></linearGradient>
 <radialGradient id="glisten" cx=".36" cy=".20" r=".86"><stop stop-color="#d9ff70"/>
 <stop offset=".48" stop-color="#99cf24"/><stop offset="1" stop-color="#39621b"/></radialGradient>
</defs>
<g id="approved-industrial-art"><image width="410" height="502" xlink:href="{base_href}"/></g>
<g id="ectoplasm-drips" fill="url(#ectoplasm)" stroke="#263d11" stroke-width="1.7">
<path d="M13 50 Q8 39 17 27 Q28 15 51 12 Q81 6 112 15 Q126 16 122 24 Q120 30 106 27
 Q93 25 90 36 Q89 53 80 52 Q75 52 75 43 Q74 30 61 34 Q51 39 44 37 Q31 32 33 51
 L35 74 Q36 91 28 92 Q20 94 20 82 Q24 67 13 50Z"/>
<path d="M383 96 Q389 79 400 82 Q407 82 408 98 V132 Q401 138 403 158 Q406 179 400 185
 Q391 188 391 173 Q392 147 385 140 Q375 131 383 96Z"/>
<path d="M5 374 Q13 359 18 369 Q23 378 20 396 Q19 413 26 425 Q31 432 23 442
 Q17 448 23 457 Q33 469 19 473 Q4 470 4 452Z"/>
<path d="M317 488 Q328 479 340 485 Q357 489 363 470 Q368 453 377 457 Q383 461 380 470
 Q377 483 387 484 Q404 487 394 495 Q388 500 366 500 H315 Q306 494 317 488Z"/>
</g>
<g id="wet-highlights" fill="none" stroke="#efff97" stroke-opacity=".73" stroke-linecap="round" stroke-width="2.4">
<path d="M19 33 Q37 18 66 20 M77 20 l15 1 M24 53 Q28 62 27 77 M390 93 Q396 87 401 92
 M397 144 l-1 20 M11 390 Q10 406 15 416 M329 491 Q353 495 365 481 M371 475 l3 -10"/>
</g>
<g id="splash-drops">''']
    # Irregular satellite spots stay off all interactive labels and live readout areas.
    for side in ("left","right","top","bottom"):
        for _ in range(11):
            if side=="left": x,y=rng.randint(11,25),rng.randint(113,351)
            elif side=="right": x,y=rng.randint(384,402),rng.randint(189,391)
            elif side=="top": x,y=rng.randint(132,356),rng.randint(7,21)
            else: x,y=rng.randint(41,365),rng.randint(478,493)
            rx,ry=round(rng.uniform(1.1,4.9),2),round(rng.uniform(1.3,6.8),2)
            parts.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="url(#glisten)" '
                         f'stroke="#365011" stroke-width=".7" transform="rotate({rng.randrange(-40,40)} {x} {y})"/>')
    if screen == "Field Lock":
        # A wet, palm-sized drag mark left across the non-interactive left bracket.
        parts.append('''<g id="drag-mark" transform="rotate(-12 48 241)" fill="url(#glisten)" opacity=".83">
<ellipse cx="45" cy="230" rx="15" ry="19"/>
<ellipse cx="44" cy="192" rx="5" ry="16"/><ellipse cx="59" cy="197" rx="4" ry="14"/>
<ellipse cx="30" cy="201" rx="4" ry="13"/><ellipse cx="24" cy="224" rx="4" ry="9"/>
<path d="M32 236 Q44 252 41 281 Q41 287 36 286 Q33 286 34 280 Q39 263 31 253Z"/>
<path d="M51 237 Q60 253 54 267 Q50 270 49 265 Q52 251 46 244Z"/>
</g>''')
    return "\n".join(parts + ["</g></svg>\n"])


def renderer(browser):
    page = browser.new_page()
    from build_editor_release import editor_html
    page.set_content(editor_html())
    artwork, crops = page.evaluate("() => [starterArtwork, templateCrops]")
    page.close()
    atlas = Image.open(BytesIO(base64.b64decode(artwork.split(",",1)[1]))).convert("RGB")

    def draw(theme, name, items, directory):
        if theme.name != "slimed-style":
            factory = PaintArt if theme.name == "made-in-ms-paint" else LCDArt
            svg = page_art(theme, name, items, factory)
            return svg, svg
        base = directory / "base"
        base.mkdir(exist_ok=True)
        file = base / (slug(name) + ".png")
        if name == "Audio Options":
            file.write_bytes((HERE / "artwork" / "audio-options.png").read_bytes())
        else:
            x,y = crops[name]
            atlas.crop((x,y,x+376,y+465)).resize((410,502),Image.Resampling.BICUBIC).save(file)
        href = "base/" + file.name
        png_data = "data:image/png;base64," + base64.b64encode(file.read_bytes()).decode()
        return slime_art(href,name), slime_art(png_data,name)
    return draw


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--chromium")
    parser.add_argument("--theme", choices=[t.name for t in THEMES])
    args = parser.parse_args()
    design = json.loads((HERE / "design.json").read_text())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=args.chromium)
        artwork = renderer(browser)
        for t in THEMES:
            if args.theme in (None,t.name):
                print(package_one(t,args.out.resolve(),browser,args.chromium,design,artwork=artwork))
        browser.close()


if __name__ == "__main__":
    main()
