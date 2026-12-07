#!/usr/bin/env python3
"""Validate a declarative Workshop and compile authored watch pages offline."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re

from PIL import Image
from playwright.sync_api import sync_playwright, expect
from native_button_profile import ACTIONS, MAX_WORKSHOP_FILE
from workshop_archive import MAX_SHARE_FILE, read_share
from theme_kit import SCREENS, slug

ROOT=Path(__file__).resolve().parents[2]
EDITOR=ROOT/"tools/visual-editor/index.html"
W,H=410,502
MAX_PAGES=8
MAX_ITEMS=96
MAX_RLE_BYTES=1_500_000
AUTHORABLE_STOCK={"Pack","Audio","Music","More","Stream","Sensors","Power"}
STOCK={
    "Pack":-2,"Audio":-3,"Music":-4,"More":-5,"Stream":-6,"Sensors":-7,"Power":-8,
    "Settings":-9,"Connection":-10,"Field Lock":-11,"Library":-12,
}
BINDINGS={name:i for i,name in enumerate((
    "", "pack_voltage","pack_temperature","wand_current","pack_status","pack_power_level",
    "pack_hardware","stream_window","lockout","equipment_link","watch_status",
    "watch_battery","watch_voltage","watch_charging","usb_power","pmic_temperature",
    "system_temperature","wifi_signal","uptime",
))}
RIG={"all":0,"gpstar-i":1,"gpstar-ii":2}
ART=re.compile(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})",re.I)
GEOMETRY=("x","y","w","h")
CONTROL_TEXT=re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
LAYER_ID=re.compile(r"[A-Za-z0-9_-]{1,96}")
FONT_LIMITS=((14,12),(20,16),(34,24),(float("inf"),48))


def text_fits(value,limit):
    return isinstance(value,str) and len(value.encode("utf-16-le"))//2<=limit and not CONTROL_TEXT.search(value)


def load_file(path):
    if not path.is_file() or not 0 < path.stat().st_size <= MAX_SHARE_FILE:
        raise ValueError("Choose a saved Workshop JSON, project JSON or ProtonLink review ZIP up to 18.1 MB.")
    raw=path.read_bytes()
    if raw.startswith(b"PK\x03\x04"):
        raw=read_share(raw)
    if len(raw)>MAX_WORKSHOP_FILE:
        raise ValueError("Workshop source exceeds 16 MB.")
    return raw


def same_layer_content(screen):
    # IDs are editor-local. A slider link points to a layer and is compared
    # by its position so an independent startup can be used as a baseline.
    indexes={e["id"]:i for i,e in enumerate(screen["els"])}
    return [{k:indexes.get(v,v) if k=="sliderLink" and isinstance(v,str) else v
             for k,v in e.items() if k not in ("id","layoutOrigin","pageTitleLayer")}
            for e in screen["els"]]


def rgb565(rgb):
    r,g,b=rgb
    return ((r>>3)<<11)|((g>>2)<<5)|(b>>3)


def valid_box(box):
    if not isinstance(box,dict) or any(type(box.get(k)) is not int for k in GEOMETRY):
        return False
    x,y,w,h=(box[k] for k in GEOMETRY)
    return 0 <= x and 0 <= y and 0 < w and 0 < h and x+w <= W and y+h <= H


def inside_safe(box):
    if not valid_box(box):
        return False
    x,y,w,h=(box[k] for k in GEOMETRY)
    for rx,ry in ((x,y),(x+w,y),(x,y+h),(x+w,y+h)):
        if not (8<=rx<=W-8 and 8<=ry<=H-8):
            return False
        if (rx-max(62,min(W-62,rx)))**2+(ry-max(62,min(H-62,ry)))**2>54**2:
            return False
    return True


def intersects(a,b):
    return max(a["x"],b["x"])<min(a["x"]+a["w"],b["x"]+b["w"]) and max(a["y"],b["y"])<min(a["y"]+a["h"],b["y"]+b["h"])


def verify_image(src, name, exact=None):
    m=ART.fullmatch(src) if isinstance(src,str) and len(src)<=2_666_668 else None
    if not m:
        raise ValueError(f"{name}: use an embedded PNG, JPEG, or WebP, up to 2 MB.")
    try:
        data=base64.b64decode(m.group(2),validate=True)
        with Image.open(io.BytesIO(data)) as image:
            if (image.format or "").lower()!=m.group(1).lower() or getattr(image,"n_frames",1)!=1 or (
                    exact is not None and image.size!=exact) or max(image.size)>2048:
                raise ValueError("unexpected image format, animation or size")
            image.verify()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as err:
        raise ValueError(f"{name}: cannot use that image ({err}).") from None


def show_error(screen,e,text):
    name=e.get("text","").replace("\n"," ").strip() or e.get("id","layer")
    raise ValueError(f"{screen} / {name}: {text}")


def select_pages(project, reference, requested):
    screens={s["name"]:s for s in project["screens"]}
    ref={s["name"]:s for s in reference["screens"]}
    for name in ("Field Lock","Connection"):
        if name not in screens or same_layer_content(screens[name])!=same_layer_content(ref[name]):
            raise ValueError(f"{name} is protected; keep the stock recovery screen unchanged.")
    changed=set()
    for name,row in screens.items():
        if name in ref and name not in ("Field Lock","Connection") and (
                same_layer_content(row)!=same_layer_content(ref[name]) or row.get("editorHidden")):
            changed.add(name)
    added={s["name"] for s in project["screens"] if s.get("pageId")}
    hidden={s["name"] for s in project["screens"] if s.get("editorHidden")}
    if hidden:
        raise ValueError("Hidden editor pages are not removable from native recovery: "+", ".join(sorted(hidden))+". Restore them first.")
    unsupported=changed-AUTHORABLE_STOCK
    if unsupported:
        raise ValueError("This local builder preserves the stock recovery surface. Unsupported edited stock screens: "+", ".join(sorted(unsupported))+".")
    required={"Pack",*added,*changed}
    wanted=set(requested) if requested else required
    if wanted!=required:
        raise ValueError("Local layout must include Pack, each changed stock page, and each authored custom page (no omissions).")
    if len(wanted)>MAX_PAGES:
        raise ValueError(f"Local layout supports at most {MAX_PAGES} total authored pages.")
    return [screens["Pack"],*(s for s in project["screens"] if s["name"]!="Pack" and s["name"] in wanted)]


def plan(project, reference, requested=()):
    pages=select_pages(project,reference,requested)
    aliases={label:idx for idx,s in enumerate(pages) for label in (s["name"],s.get("pageId")) if label}
    result=[]
    if "Music" in aliases and project.get("fixedButtons"):
        raise ValueError("Restore Music's fixed shortcut customizations before replacing that screen, or keep stock Music.")
    for page in pages:
        name=page["name"]
        if not text_fits(name,96):
            raise ValueError("Screen names may have up to 96 characters and no hidden control characters.")
        if len(page["els"])>MAX_ITEMS:
            raise ValueError(f"{name}: too many layers (maximum {MAX_ITEMS}).")
        if any(not LAYER_ID.fullmatch(e["id"]) for e in page["els"]):
            raise ValueError(f"{name}: a layer ID is too long or invalid.")
        if len({e["id"] for e in page["els"]})!=len(page["els"]):
            raise ValueError(f"{name}: layer IDs must be unique.")
        buttons, fields=[],[]
        for e in page["els"]:
            if not e.get("visible", True):
                continue
            if not valid_box(e):
                show_error(name,e,"must fit the 410 × 502 canvas in whole pixels")
            if e.get("type")=="image" and e.get("src"):
                verify_image(e["src"],f"{name} / {e['id']}")
            if e.get("type")=="slider" or e.get("sliderLink"):
                show_error(name,e,"custom sliders are not supported; use a stock Audio screen or a supported volume step action")
            target=e.get("target")
            action=e.get("buttonCommand") or e.get("action")
            if target or action:
                if e.get("type")!="button" or (target and action):
                    show_error(name,e,"assign a button either a destination or a supported command, never both")
                if target and target not in aliases and target not in STOCK:
                    show_error(name,e,f"navigation destination {target!r} is missing or not supported")
                if action and action not in ACTIONS:
                    show_error(name,e,f"unsupported action {action!r}; select a reviewed GPStar command")
                touch=e.get("touchBounds",e)
                if (not inside_safe(e) or not inside_safe(touch) or touch["w"]<44 or touch["h"]<44 or
                        not intersects(touch,e)):
                    show_error(name,e,"art and touch must be in the rounded safe area, overlap each other, and touch must be at least 44 × 44 px")
                previous=next((b for b in buttons if intersects(b["touch"],touch)),None)
                if previous:
                    show_error(name,e,f"touch region overlaps {previous['label']!r}; move it before building")
                label=e["text"].replace("\n"," ").strip() or target or action
                if not text_fits(label,96):
                    show_error(name,e,"button labels may have up to 96 characters without hidden controls")
                # The guard belongs to the command. The selected hold is
                # never below native's independent minimum.
                authored=int(e.get("hold",0))
                if not 0<=authored<=10000 or target and authored:
                    show_error(name,e,"hold must be 0–10000 ms (navigation is tap-only)")
                required=1000 if action in ("start","stop","vent") or str(action).startswith("stream_") else 0
                hold=required if e.get("buttonCommand") else max(required,authored)
                buttons.append(dict(id=e["id"],label=label,touch={k:touch[k] for k in GEOMETRY},
                    art={k:e[k] for k in GEOMETRY},route=aliases.get(target,STOCK.get(target,-1)),
                    target=target or None,action=action or None,hold_ms=hold))
            binding=e.get("binding","")
            generation=e.get("rigVisibility","all")
            # Design text is rendered as part of the authored appearance.
            if e.get("bindingFormat")=="design":
                binding=""
            if binding not in BINDINGS or binding in ("watch_voltage","pmic_temperature"):
                show_error(name,e,f"unsupported display binding {binding!r} on this native framework; use Design text or a stock screen")
            if e.get("bindingFormat") not in (None,"","design","sample"):
                show_error(name,e,"local build supports Design text and Field value with units only")
            if binding=="pack_temperature" and generation=="gpstar-i":
                show_error(name,e,"Pack Temperature requires GPStar Gen II; select All rigs or Gen II")
            if binding or generation!="all":
                if e.get("type") not in ("label","crt","panel") or target or action:
                    show_error(name,e,"live data or rig tags belong to a read-only display layer")
                if not text_fits(e["text"],120):
                    show_error(name,e,"dynamic display text may have up to 120 characters without hidden controls")
                fields.append(dict(id=e["id"],rect={k:e[k] for k in GEOMETRY},binding=binding,
                    rig=generation,fg=e["fg"],bg=e["bg"],font=next(size for max_font,size in FONT_LIMITS if e["font"]<=max_font),
                    text=e["text"],baked=bool(e.get("artwork"))))
        if len(buttons)>64 or len(fields)>64:
            raise ValueError(f"{name}: firmware supports up to 64 controls and 64 readouts per page.")
        result.append(dict(name=name,id=page.get("pageId"),buttons=buttons,fields=fields))
    reachable={0}
    while True:
        expanded=reachable|{b["route"] for i in reachable for b in result[i]["buttons"] if b["route"]>=0}
        if expanded==reachable:
            break
        reachable=expanded
    missing=[p["name"] for i,p in enumerate(result) if i not in reachable]
    if missing:
        raise ValueError("No route from Pack to "+", ".join(missing)+". Add a reachable navigation button.")
    recovery={STOCK[name] for name in ("More","Settings","Connection")}
    good={i for i,p in enumerate(result) if any(b["route"] in recovery for b in p["buttons"])}
    while True:
        expanded=good|{i for i,p in enumerate(result) if any(b["route"] in good for b in p["buttons"])}
        if expanded==good:
            break
        good=expanded
    stranded=[p["name"] for i,p in enumerate(result) if i not in good]
    if stranded:
        raise ValueError("No recovery route back to stock menus from "+", ".join(stranded)+". Add a route to stock More, Settings, or Connection.")
    art=project.get("themeArt",{})
    if not isinstance(art,dict) or set(art)-{slug(s) for s in SCREENS}:
        raise ValueError("Screen artwork must use a supported stock canvas name.")
    for name,value in art.items():
        verify_image(value,f"Theme artwork / {name}",(W,H))
    if "themeAudioOptions" in project:
        verify_image(project["themeAudioOptions"],"Theme artwork / Audio Options",(W,H))
    return result


def cstr(text):
    # Quote user data byte-by-byte; never generate C syntax from it.
    return '"'+"".join(chr(b) if 32<=b<127 and b not in (34,92,63) else f"\\{b:03o}" for b in text.encode("utf-8"))+'"'


def image_rle(image):
    if image.size!=(W,H):
        raise ValueError(f"Editor produced {image.size}, expected {W} × {H}.")
    paletted=image.convert("RGB").quantize(colors=256,dither=Image.Dither.NONE)
    colors=paletted.getpalette()
    palette=[rgb565(colors[i:i+3]) for i in range(0,len(colors),3)]
    palette+= [0]*(256-len(palette))
    pixels=paletted.tobytes()
    data=bytearray()
    index=0
    while index<len(pixels):
        stop=index+1
        while stop<min(index+255,len(pixels)) and pixels[stop]==pixels[index]:
            stop+=1
        data.extend((stop-index,pixels[index]))
        index=stop
    return palette,data


def lines_for_array(values):
    return ",\n".join("  "+",".join(map(str,values[i:i+30])) for i in range(0,len(values),30))


def write_header(out,pages,bitmaps):
    size=sum(len(data) for _,data in bitmaps)
    if size>MAX_RLE_BYTES:
        raise ValueError(f"Artwork uses {size:,} encoded bytes; limit {MAX_RLE_BYTES:,}. Simplify large imagery or use fewer pages.")
    lines=["/* Generated by compile_local_workshop.py; do not edit. */","#pragma once",
           "#define PL_WORKSHOP_PACK_PAGE 0",f"#define PL_WORKSHOP_PAGE_COUNT {len(pages)}"]
    for i,((palette,data),page) in enumerate(zip(bitmaps,pages)):
        lines.extend((f"static const uint16_t ws_palette_{i}[]={{\n{lines_for_array(palette)}\n}};",
                      f"static const uint8_t ws_rle_{i}[]={{\n{lines_for_array(data)}\n}};"))
        if page["buttons"]:
            lines.append(f"static const pl_workshop_button_t ws_buttons_{i}[]={{")
            for button in page["buttons"]:
                rect=button["touch"]
                lines.append("{"+",".join([*(str(rect[k]) for k in GEOMETRY),str(button["route"]),
                    str(button["hold_ms"]),ACTIONS.get(button["action"],"PL_BIND_DEFAULT"),cstr(button["label"]),
                    *(str(button["art"][k]) for k in GEOMETRY)])+"},")
            lines.append("};")
        if page["fields"]:
            lines.append(f"static const pl_workshop_field_t ws_fields_{i}[]={{")
            for field in page["fields"]:
                rect=field["rect"]
                lines.append("{"+",".join([*(str(rect[k]) for k in GEOMETRY),
                    "0x"+field["fg"][1:],"0x"+field["bg"][1:],str(field["font"]),
                    str(RIG[field["rig"]]),str(BINDINGS[field["binding"]]),cstr(field["text"])])+"},")
            lines.append("};")
    lines.append("static const pl_workshop_page_t pl_workshop_pages[]={")
    for i,page in enumerate(pages):
        btns,fields=page["buttons"],page["fields"]
        lines.append("{"+",".join([cstr(page["name"]),f"ws_palette_{i}",f"ws_rle_{i}",f"sizeof(ws_rle_{i})",
            f"ws_buttons_{i}" if btns else "NULL",str(len(btns)),f"ws_fields_{i}" if fields else "NULL",str(len(fields))])+"},")
    lines.append("};")
    (out/"workshop_layout.h").write_text("\n".join(lines)+"\n")
    return size


def compile_workshop(source,out,chromium=None,requested=()):
    raw=load_file(source)
    if out.exists() and any(out.iterdir()):
        raise ValueError("Choose a new or empty output folder; existing builds are never overwritten.")
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path=chromium) as browser:
        page=browser.new_page(viewport={"width":1440,"height":1000},device_scale_factor=1)
        blocked=[]
        page.route("http*://**",lambda route:(blocked.append(route.request.url),route.abort()))
        page.goto(EDITOR.as_uri())
        reference=page.evaluate("() => JSON.parse(JSON.stringify(project))")
        response=page.evaluate("""async raw => {
          try {
            if (!await readEditorDraft(raw,'Local Workshop',beginEditorOpen()))
              throw Error('Draft changed during validation');
            return {draft:project,buttonProfile:buttonRecords(project).profile,preflight:checkWatchProject()};
          } catch (error) { return {error:error.message}; }
        }""",raw.decode("utf-8-sig"))
        if "error" in response:
            raise ValueError(response["error"])
        issues=response["preflight"]["issues"]
        if issues:
            details=[" / ".join(x for x in (r["page"],r["label"]) if x) + (": " if r["page"] else "")
                     + r["message"] for r in issues]
            raise ValueError("Design checks failed:\n" + "\n".join(details))
        validated=response["draft"]
        pages=plan(validated,reference,requested)
        bitmaps=[]
        watch=page.locator("#watch")
        for i,screen in enumerate(pages):
            page.evaluate("""p => {
                preview=true;showReviewOverlay=true;rehearsalState='ready';rigPreview='unknown';
                switchScreen(p.name);
                for(const field of p.fields){
                    const e=current().els.find(layer=>layer.id===field.id);
                    // Natively rendered display layers never leak their
                    // simulated text from the artwork into the live page.
                    if(e.artwork){ e.rigVisibility='gpstar-i'; }
                    else e.visible=false;
                }
                renderCanvas();
                $('workspace').style.background='#000';
                $('watch').style.boxShadow='none';
            }""",screen)
            page.evaluate("() => document.fonts.ready")
            frame=Image.open(io.BytesIO(watch.screenshot(scale="css",animations="disabled"))).convert("RGB")
            frame.save(out/f"page-{i:02d}.png")
            bitmaps.append(image_rle(frame))
        if blocked:
            raise ValueError("Artwork requested a network resource. Use embedded local images only.")
    size=write_header(out,pages,bitmaps)
    report={"format":"protonlink-local-layout","version":1,"inputSha256":hashlib.sha256(raw).hexdigest(),
            "width":W,"height":H,"encodedArtworkBytes":size,"pages":pages,
            "protectedScreens":["Field Lock","Connection"],"entry":0}
    (out/"layout-manifest.json").write_text(json.dumps(report,indent=2)+"\n")
    preview={**report,"pages":[{**p,"image":"data:image/png;base64,"+base64.b64encode(
              (out/f"page-{i:02d}.png").read_bytes()).decode("ascii")} for i,p in enumerate(pages)]}
    (out/"protonlink-layout-preview.json").write_text(json.dumps(preview,separators=(",",":"))+"\n")
    fallback={**reference,**{k:validated[k] for k in ("themeArt","themeAudioOptions") if k in validated}}
    (out/"stock-theme-design.json").write_text(json.dumps(fallback,separators=(",",":"))+"\n")
    if response["buttonProfile"]["buttons"]:
        (out/"stock-button-profile.json").write_text(json.dumps(response["buttonProfile"],separators=(",",":"))+"\n")
    return report


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source",type=Path)
    ap.add_argument("--out",type=Path,required=True)
    ap.add_argument("--chromium")
    args=ap.parse_args()
    try:
        report=compile_workshop(args.source,args.out,args.chromium)
    except (ValueError,OSError,AssertionError) as error:
        ap.exit(1,f"Cannot build Workshop: {error}\n")
    print(f"Validated {len(report['pages'])} authored pages; {report['encodedArtworkBytes']:,} encoded art bytes.")


if __name__=="__main__":
    main()
