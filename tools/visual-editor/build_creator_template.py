#!/usr/bin/env python3
"""Build a neutral starter project with separate, non-shipping geometry guides."""
import argparse
from html import escape
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from playwright.sync_api import sync_playwright

from build_alternate_packs import Art, Theme, package_one, page_art, runtime_data

HERE = Path(__file__).resolve().parent
TEMPLATE = Theme("creator-template", "ProtonLink Creator Template", "PL",
                 "WATCH CONTROLLER", "#31383d", "#161c20", "#303940", "#748287",
                 "#acd7e2", "#f2f4f2")
DOCK = ("Pack", "Audio", "Music", "More")
STREAMS = ("Proton", "Stasis", "Slime", "Meson", "Spectral", "Halloween", "Christmas", "Custom")
AUDIO_PRESETS = ((36,130,166,69), (207,130,166,69), (36,207,166,69),
                 (207,207,166,69), (36,285,337,51), (36,342,337,51))
STATUS = (126,33,250,24)
OFFLINE_CONNECTION = (234,21,144,46)


class NeutralArt(Art):
    """Make a legible generic face; no logo or franchise imagery is included."""
    def bezel(self, section):
        self.group("neutral-enclosure")
        self.rect(0,0,410,502,"#0b1116")
        self.rect(5,5,400,492,"#22292e","#65777d",42,2)
        self.rect(12,12,386,478,"none","#434e53",35,1)
        self.rect(106,22,277,43,"#060f10","#596c71",5,1)
        self.text(60,48,"PL",18,"#acd7e2")
        if section:
            self.text(205,109,section,17,spacing=1.6)
        self.end()

    def panel(self, x, y, w, h, status=None, active=False):
        color = status or ("#acd7e2" if active else "#758488")
        self.rect(x+1,y+1,w-2,h-2,"#263037",color,7,1.5)
        self.line(x+10,y+8,x+w-10,y+8,color,1,.45)

    def glass(self, x, y, w, h):
        # Keep the Pack link caption on a dark surface below the main reading.
        if (x,y,w,h)==(131,78,249,107):
            h+=12
        self.rect(x,y,w,h,"#071611","#647775",7,1.3)

    def instrument(self, x, y, r):
        # Plain equipment plate that creators can delete or replace.
        self.rect(x-r,y-r,r*2,r*2,"#29363c","#748287",5)
        self.rect(x-r/2,y-r/4,r,r/2,"#111c23","#a9c5c8",4)

    def field_lock(self):
        self.panel(96,240,218,227,active=True)
        self.rect(192,303,26,20,"#acd7e2",radius=4)
        self.path("M197 304 V298 A8 8 0 0 1 213 298 V304",
                  stroke="#acd7e2",weight=3)
        self.text(205,351,"HOLD TO UNLOCK",16,spacing=.65)
        self.text(205,377,"2.0 SEC",11,"#acd7e2")


def region_map(assets):
    """Guide boxes reflect the exported controller layout, not editor mock coordinates."""
    g,p = assets["geometry"], assets["pack"]
    maps = {}

    def row(screen, kind, name, bounds, hold=None):
        x,y,w,h=bounds
        if x<0 or y<0 or w<=0 or h<=0 or x+w>410 or y+h>502:
            raise ValueError(f"Guide '{name}' is out of bounds: {bounds}")
        info={"kind":kind,"name":name,"rect":bounds}
        if hold is not None:
            info["hold_ms"]=hold
        maps.setdefault(screen,[]).append(info)

    def group(screen, key, names, kind="touch", hold=None):
        if len(names)!=len(g[key]):
            raise ValueError(f"Guide list no longer matches {key}")
        for name, rect in zip(names,g[key]):
            row(screen,kind,name,rect,hold)

    def dock(screen, key):
        group(screen,key,DOCK)

    row("field-lock","live","Watch status",STATUS)
    row("field-lock","touch","Connection (offline only)",OFFLINE_CONNECTION)
    group("field-lock","field_unlock",("Unlock",),hold=2000)
    row("pack","live","Watch status",p["bindings"]["watch_status"])
    row("pack","live","Pack telemetry",p["bindings"]["pack_status"])
    x,y,w,h=p["bindings"]["pack_status"]
    row("pack","live","Link caption",(x,y+h+2,w,19))
    for command in ("start","stop","vent"):
        row("pack","touch",command.title(),p["controls"][command],1000)
    for k in DOCK:
        row("pack","touch",k,p["controls"][k])

    row("audio","live","Watch status",STATUS)
    group("audio","audio_sliders",("Master","Effects","Music"),"interactive")
    group("audio","audio_keys",("Master −","Master +","Effects −","Effects +","Music −","Music +"))
    row("audio","live","Volume notice",(20,399,370,18))
    dock("audio","audio_dock")
    row("audio-options","live","Watch status",STATUS)
    row("audio-options","live","Audio notice (native)",(126,49,250,22))
    for name, rect in zip(("Convention","Indoor","Parade","Quiet","Reduce/restore","Back to mixer"),
                          AUDIO_PRESETS):
        row("audio-options","touch",name,rect)
    dock("audio-options","audio_dock")

    row("music","live","Watch status",STATUS)
    row("music","live","Track and player status",(58,153,294,83))
    group("music","music_toggles",("Mute","Repeat","Shuffle"))
    group("music","music_transport",("Previous","Play/pause","Stop","Next"))
    group("music","music_library",("Track list",))
    dock("music","music_dock")
    row("more","live","Watch status",STATUS)
    group("more","more_keys",("Stream","Sensors","Power","Setup","Field Lock","Connection"))
    dock("more","more_dock")

    row("stream","live","Watch status",STATUS)
    group("stream","stream_header",("Selected stream",),"live")
    group("stream","stream_buttons",STREAMS,hold=1000)
    dock("stream","stream_dock")

    for page in ("sensors","power"):
        row(page,"live","Watch status",STATUS)
        row(page,"live","Page indicator",(164,354,82,22))
        group(page,"sensor_keys",("Previous page","Next page"))
        dock(page,"sensor_dock")
    group("sensors","sensor_fields",("Pack battery","Pack temp","Wand current","Stream window"),"live")
    row("sensors","live","Diagnostics can cover this area (page 2)",(32,80,347,254))
    group("power","power_fields",
          ("Watch battery","Voltage","USB power","Charge","PMIC temp","System temp"),"live")
    return maps


def guide_svg(screen, regions):
    parts=[f'''<svg xmlns="http://www.w3.org/2000/svg" width="410" height="502" viewBox="0 0 410 502">
<title>{escape(screen)} / fixed geometry reference only</title>
<g id="runtime-guide" font-family="monospace" font-size="9" font-weight="bold">
<rect x="11" y="11" width="388" height="480" rx="35" fill="none" stroke="#e6ebef"
 stroke-opacity=".7" stroke-dasharray="4 5"/>''']
    # Draw broad diagnostic coverage before labels and smaller touch targets.
    for item in sorted(regions,key=lambda r:r["rect"][2]*r["rect"][3],reverse=True):
        x,y,w,h=item["rect"]
        color={"touch":"#ffcc6e","live":"#94dbff","interactive":"#dfbcff"}[item["kind"]]
        label=item["name"]+(" · "+str(item["hold_ms"]/1000)+"s" if "hold_ms" in item else "")
        size=min(w-4,max(15,len(label)*5.1+5))
        parts.append(f'<rect x="{x+.5}" y="{y+.5}" width="{w-1}" height="{h-1}" rx="1.5" '
                     f'fill="{color}" fill-opacity=".1" stroke="{color}" stroke-dasharray="4 2"/>')
        parts.append(f'<rect x="{x+2}" y="{y+2}" width="{size}" height="12" fill="#101e26"/>')
        parts.append(f'<text x="{x+4}" y="{y+11}" fill="{color}" textLength="{size-4}" '
                     f'lengthAdjust="spacingAndGlyphs">{escape(label)}</text>')
    return "\n".join(parts+["</g></svg>\n"])


def neutral_art(theme, name, items, directory):
    svg=page_art(theme,name,items,NeutralArt)
    return svg,svg


def package_template(built, rendered_path, deliverable):
    """Wrap the neutral source with geometry guides and an offline editor."""
    from build_editor_release import editor_html

    rendered=runtime_data(rendered_path)
    guides=region_map(rendered)
    with ZipFile(built) as source, ZipFile(deliverable,"w",compression=ZIP_DEFLATED) as kit:
        for item in source.infolist():
            if item.filename not in {"README.md","manifest.json","SWAP-IN.txt","source/visual-editor.html"}:
                kit.writestr(item,source.read(item))
        manifest=json.loads(source.read("manifest.json"))
        kit.writestr("visual-editor.html", editor_html(source.read("source/design.json")))
        manifest["creator_geometry"]="guides/layout-map.json"
        manifest["guide_files"]={screen:f"guides/{screen}.svg" for screen in guides}
        kit.writestr("manifest.json",json.dumps(manifest,indent=2)+"\n")
        kit.write(HERE/"CREATOR_TEMPLATE.md","START-HERE.md")
        kit.writestr("guides/layout-map.json",json.dumps(
            {"canvas_px":[410,502],"rect_order":["x","y","width","height"],"screens":guides},indent=2)+"\n")
        for screen,regions in guides.items():
            kit.writestr(f"guides/{screen}.svg",guide_svg(screen,regions))
    return deliverable


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out",type=Path,required=True)
    ap.add_argument("--chromium")
    args=ap.parse_args()
    out=args.out.resolve()
    design=json.loads((HERE/"design.json").read_text())
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,executable_path=args.chromium)
        built=package_one(TEMPLATE,out,browser,args.chromium,design,artwork=neutral_art)
        browser.close()
    print(package_template(built, out/TEMPLATE.name/"approved-assets.js",
                           out/"ProtonLink-Theme-Template.zip"))


if __name__=="__main__":
    main()
