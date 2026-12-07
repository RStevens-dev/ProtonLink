#!/usr/bin/env python3
"""Render the approved editor layout into native LVGL 9 watch assets."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageOps
from playwright.sync_api import sync_playwright

from theme_kit import slug, validate_theme, write_review_kit
from build_editor_release import editor_html
from workshop_archive import MAX_SHARE_FILE, read_share
from native_button_profile import ACTIONS as NATIVE_ACTIONS, MAX_WORKSHOP_FILE, parse_native_profile, picture_valid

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



NATIVE_EXTRA_IMAGE_BUDGET = 96 * 1024

def indexed_raster(im, bits):
    """LVGL indexed data uses a BGRA palette, then packed rows, high nibble first."""
    if bits not in (4, 8):
        raise ValueError("Expected 4-bit or 8-bit native palette")
    colors = 1 << bits
    indexed = im.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT)
    palette = indexed.getpalette()[:3*colors]
    palette.extend([0]*(3*colors-len(palette)))
    data = bytes(channel for r, g, b in zip(palette[0::3],palette[1::3],palette[2::3])
                 for channel in (b,g,r,255))
    pixels = indexed.tobytes()
    if bits == 8:
        return im.width, data+pixels, indexed.convert("RGB")
    rows = bytearray()
    for start in range(0, len(pixels), im.width):
        row = pixels[start:start+im.width]
        packed = bytearray(value<<4 for value in row[0::2])
        for i, value in enumerate(row[1::2]):
            packed[i] |= value
        rows.extend(packed)
    return (im.width+1)//2, data+rows, indexed.convert("RGB")


def image_descriptor(name, size, color_format, stride, data):
    w,h = size
    rows = ["    " + ",".join(f"0x{x:02x}" for x in data[i:i+24]) + ","
            for i in range(0, len(data), 24)]
    return (f"static const uint8_t {name}_data[] __attribute__((aligned(4))) = {{\n"
            + "\n".join(rows) + "\n};\n"
            + f"static const lv_image_dsc_t {name} = {{\n"
            + f"    .header = {{ .magic=LV_IMAGE_HEADER_MAGIC, .cf={color_format}, .w={w}, .h={h}, .stride={stride} }},\n"
            + f"    .data_size=sizeof({name}_data), .data={name}_data\n}};\n")


def descriptor(name, im, *, indexed=False):
    if indexed:
        stride,data,_ = indexed_raster(im, 8)
        return image_descriptor(name,im.size,"LV_COLOR_FORMAT_I8",stride,data)
    return image_descriptor(name,im.size,"LV_COLOR_FORMAT_RGB565",im.width*2,rgb565(im))


def image_storage_bytes(im, format_name):
    if format_name == "RGB565":
        return im.width*im.height*2
    if format_name == "I8":
        return 1024+im.width*im.height
    if format_name == "I4":
        return 64+((im.width+1)//2)*im.height
    raise ValueError("Unknown native button image format")


def choose_profile_formats(images, limit=NATIVE_EXTRA_IMAGE_BUDGET):
    """Keep full color where possible; compact the largest gains first."""
    chosen = {name:"RGB565" for name in images}
    total = sum(image_storage_bytes(im,"RGB565") for im in images.values())
    for target in ("I8","I4"):
        def saved(name):
            im=images[name]
            return image_storage_bytes(im,chosen[name])-image_storage_bytes(im,target)
        for name in sorted(images,key=lambda name:(-saved(name),name)):
            if total <= limit:
                break
            gain=saved(name)
            if gain > 0:
                chosen[name]=target
                total-=gain
    if total > limit:
        raise ValueError("Button images exceed the native artwork budget even with compact palettes. Remove some custom images.")
    return chosen,total


def crop(im, e):
    x, y, w, h = rect(e)
    return im.crop((x, y, x+w, y+h))


# Take unlabeled touch plates from the approved Audio artwork. Stretch the
# center independently so the engraved corners and fasteners retain their size.
def blank_plate(art, bounds, clear, texture):
    plate = art.crop(bounds)
    x, y, w, h = clear
    strip = plate.crop((texture, y, texture+18, y+h))
    for start in range(0, w, strip.width):
        tile = strip if start // strip.width % 2 == 0 else ImageOps.mirror(strip)
        plate.paste(tile.crop((0, 0, min(tile.width, w-start), h)), (x+start, y))
    return plate


def fit_plate(plate, size):
    width, height = size
    xs, ys = (0, 17, plate.width-17, plate.width), (0, 11, plate.height-11, plate.height)
    Xs, Ys = (0, 17, width-17, width), (0, 11, height-11, height)
    image = Image.new("RGB", size)
    for row in range(3):
        for col in range(3):
            region = plate.crop((xs[col], ys[row], xs[col+1], ys[row+1]))
            dimensions = Xs[col+1]-Xs[col], Ys[row+1]-Ys[row]
            image.paste(region.resize(dimensions, Image.Resampling.LANCZOS), (Xs[col], Ys[row]))
    return image


MUSIC_TOGGLES = [(39+111*i,81,108,50) for i in range(3)]
MUSIC_TRANSPORT = [(33,254,76,70), (113,254,112,70), (229,254,65,70), (298,254,77,70)]


def equipment_tile(plate, size, icon):
    tile = fit_plate(plate, size)
    if not icon:
        return tile
    glyph = Image.new("RGBA", (132,104))
    pen = ImageDraw.Draw(glyph)
    green = (141,238,143,255)
    if icon == "lock":
        pen.arc((37,7,95,71),180,360,fill=green,width=13)
        pen.line((43,41,43,60),fill=green,width=12)
        pen.line((89,41,89,60),fill=green,width=12)
        pen.rounded_rectangle((24,45,108,100),radius=12,fill=green)
        pen.ellipse((60,58,73,71),fill=(22,45,23,255))
        pen.rectangle((64,68,69,81),fill=(22,45,23,255))
    else:
        for inset in (0,22,44):
            pen.arc((8+inset,15+inset,124-inset,127-inset),222,318,fill=green,width=12)
        pen.ellipse((60,82,72,94),fill=green)
    glyph = glyph.resize((38,30),Image.Resampling.LANCZOS)
    tile.paste(glyph,((tile.width-glyph.width)//2,11),glyph)
    return tile


def dress_controls(name, image, plates, groups, sensor_dock):
    def stamp(plate, rect):
        x, y, w, h = rect
        image.paste(fit_plate(plates[plate], (w, h)), (x, y))

    if name == "Music":
        for bounds in MUSIC_TOGGLES:
            stamp("green", bounds)
        for bounds, plate in zip(MUSIC_TRANSPORT, ("steel", "green", "steel", "steel")):
            stamp(plate, bounds)
    elif name == "More":
        setup = groups["more_keys"][3]
        x, y, w, h = rect(setup)
        metal = blank_plate(image, (x,y,x+w,y+h), (38,5,w-76,h-14), 18)
        for i in (4,5):
            x, y, w, h = rect(groups["more_keys"][i])
            if i==4:
                image.paste(equipment_tile(metal,(w,h),"lock"),(x,y))
            else:
                image.paste((3,5,4),(x-3,y-2,x+w+3,y+h+3))
        return metal
    elif name == "Power":
        image.paste(sensor_dock.crop((19, 417, 390, 486)), (19, 417))


STREAM_ACTIONS = ("proton", "stasis", "slime", "meson", "spectral", "halloween", "christmas", "custom")


def approved_assets(page, design, capture, dest, audio_options_path, *, review=False, profile=None):
    """Export static art separately from live LVGL widgets."""
    screens = {screen["name"]: screen["els"] for screen in design["screens"]}
    stream, audio, field = (screens[name] for name in ("Stream", "Audio", "Field Lock"))
    streams = [unique(stream, "action", "stream_" + name) for name in STREAM_ACTIONS]
    sliders = [unique(audio, "sliderChannel", name) for name in ("master", "effects", "music")]
    pairs = [[next(e for e in audio if e.get("sliderLink") == slider["id"] and e.get("sliderDelta") == direction)
              for direction in (-1, 1)] for slider in sliders]
    music, more, sensors, power = (screens[name] for name in ("Music", "More", "Sensors", "Power"))
    selection = unique(stream, "streamSelection", True)
    unlock = unique(field, "action", "unlock")
    if any(e["hold"] != 1000 or min(e["w"], e["h"]) < 48 for e in streams) or unlock["hold"] != 2000:
        raise ValueError("Approved layout requires 1 s Stream and 2 s Field Lock holds and usable touch targets")
    groups = {
        "stream_buttons": streams,
        "stream_dock": [unique(stream, "target", name) for name in DESTINATIONS],
        "stream_header": [selection],
        "audio_sliders": sliders,
        "audio_keys": [e for pair in pairs for e in pair],
        "audio_dock": [unique(audio, "target", name) for name in DESTINATIONS],
        "field_unlock": [unlock],
        "music_keys": [unique(music, "action", name) for name in ("previous", "play_pause", "next")],
        "music_library": [unique(music, "target", "Library")],
        "music_dock": [unique(music, "target", name) for name in DESTINATIONS],
        "more_keys": [unique(more, "target", name) for name in ("Stream", "Sensors", "Power", "Settings", "Legacy", "About")],
        "more_dock": [unique(more, "target", name) for name in DESTINATIONS],
        "sensor_fields": [unique(sensors, "binding", name) for name in
                          ("pack_voltage", "pack_temperature", "wand_current", "stream_window")],
        "sensor_keys": [unique(sensors, "target", name) for name in ("Power", "System")],
        "sensor_dock": [unique(sensors, "target", name) for name in DESTINATIONS],
        "power_fields": [unique(power, "binding", name) for name in
                         ("watch_battery", "watch_voltage", "usb_power", "watch_charging", "pmic_temperature", "system_temperature")],
        "power_keys": [e for e in power if e.get("target")],
    }
    for name in ("stream_buttons", "stream_dock", "audio_sliders", "audio_keys", "audio_dock"):
        items = groups[name]
        if any(overlap(e, other) for i, e in enumerate(items) for other in items[i+1:]):
            raise ValueError(f"Overlapping touch targets: {name}")
    output = ["/* Generated approved layout assets. */\n#pragma once\n"]
    for name, items in groups.items():
        output.append(f"static const pl_pack_rect_t pl_approved_{name}[] = {{\n")
        output.extend("    {" + ",".join(map(str, rect(e))) + "},\n" for e in items)
        output.append("};\n")
    for name, rectangles in (("music_toggles", MUSIC_TOGGLES), ("music_transport", MUSIC_TRANSPORT)):
        output.append(f"static const pl_pack_rect_t pl_approved_{name}[] = {{\n")
        output.extend("    {" + ",".join(map(str, bounds)) + "},\n" for bounds in rectangles)
        output.append("};\n")
    with Image.open(audio_options_path) as source:
        audio_options = source.convert("RGB")
    if audio_options.size != (W, H):
        raise ValueError("Audio Options artwork must be 410 x 502")
    plates = {
        "steel": blank_plate(audio_options, (36,343,374,394), (68,14,208,26), 287),
        "green": blank_plate(audio_options, (208,130,373,201), (29,22,111,32), 16),
    }
    sensor_dock = None
    # The Field Lock artwork already includes its prompt. Keep only the unlock geometry.
    for name, hidden in (("Stream", []), ("Audio", sliders), ("Field Lock", [unlock]), ("Music", []),
                         ("More", []), ("Sensors", groups["sensor_fields"]), ("Power", groups["power_fields"])):
        if review:
            page.evaluate("name => { screen=name; selected=null; preview=true; safe=false; render(); }", name)
            capture().save(dest / (slug(name) + "-preview.png"))
        page.evaluate("""([name, ids, profile]) => {
            screen=name; selected=null; preview=true; safe=false;
            // The native profile draws its assigned artwork and label over this backing plate.
            // Keep the full authored draft for the review preview and portable source.
            const currentPage=current(), saved=[];
            function hideCompiledOverride(element,slot){
              const binding=Object.hasOwn(profile,slot)?profile[slot]:null;
              if(!binding)return;
              const keys=[...(binding.picture?['buttonPicture','buttonPictureFit']:[]),
                          ...(binding.action?['buttonCommand']:[])];
              for(const key of keys)if(Object.hasOwn(element,key)){
                saved.push([element,key,element[key]]);
                delete element[key];
              }
            }
            for(const element of currentPage.els)hideCompiledOverride(element,propSlot(currentPage,element));
            if(name==='Music')for(const [slot,element] of Object.entries(project.fixedButtons||{}))
              hideCompiledOverride(element,slot);
            globalThis.nativePlateOverrides=saved;
            // Render the Gen II layer so its backing/readout can be extracted,
            // then strip the readout like every other live Sensors value.
            const oldRig=rigPreview;
            if(name==='Sensors')rigPreview='gpstar-ii';
            try { render(); } finally { rigPreview=oldRig; }
            document.querySelectorAll('.gpstar-selected').forEach(tile=>tile.classList.remove('gpstar-selected'));
            document.querySelectorAll('.stream-header').forEach(header=>header.style.visibility='hidden');
            for(const id of ids) document.querySelector('[data-id="'+id+'"]').style.visibility='hidden';
            const paint = (x,y,w,h,bg) => {
                const patch=document.createElement('div');
                Object.assign(patch.style,{position:'absolute',left:x+'px',top:y+'px',width:w+'px',height:h+'px',background:bg});
                document.getElementById('watch').append(patch);
            };
            paint(112,24,270,38,'#040904');
            if(name==='Stream') paint(122,79,262,41,'#021003');
            if(name==='Music') {
                paint(38,82,334,49,'#040d05');
                paint(41,143,326,96,'#030b04');
                paint(32,251,344,77,'#050c06');
            }
            if(name==='Sensors' || name==='Power') paint(175,350,62,37,'#030a04');
        }""", [name, [e["id"] for e in hidden], profile or {}])
        image = capture()
        if name == "Sensors":
            sensor_dock = image
        metal = dress_controls(name, image, plates, groups, sensor_dock)
        if metal is not None:
            _, _, width, height = rect(groups["more_keys"][5])
            for suffix, size, icon in (("tile",(width,height),"wifi"),("compact",(144,46),None)):
                connection = equipment_tile(metal,size,icon)
                output.append(descriptor("pl_approved_connection_"+suffix,connection,indexed=True))
                connection.save(dest / f"approved-connection_{suffix}.png")
        name = name.lower().replace(" ", "_")
        image.save(dest / f"approved-{name}.png")
        output.append(descriptor("pl_approved_" + name, image, indexed=True))
        page.evaluate("""() => {
            for(const [element,key,value] of globalThis.nativePlateOverrides)element[key]=value;
            delete globalThis.nativePlateOverrides;
            document.querySelectorAll('#watch > div:not(.el):not(#safe)').forEach(node=>node.remove());
        }""")
    audio_options.save(dest / "approved-audio_options.png")
    output.append(descriptor("pl_approved_audio_options", audio_options, indexed=True))
    (dest / "pl_approved_assets.h").write_text("".join(output))
    return {**{name: [rect(e) for e in items] for name, items in groups.items()},
            "music_toggles": MUSIC_TOGGLES, "music_transport": MUSIC_TRANSPORT}


def write_native_profiles(profile, geometry, pack_controls, dest):
    """Keep original rectangles, with per-slot opaque button image surfaces."""
    placements = {f"pack.{name}": controls["rect"]
                  for name, controls in pack_controls.items() if name in ACTIONS}
    placements.update(zip((f"stream.{name}" for name in STREAM_ACTIONS), geometry["stream_buttons"]))
    placements.update(zip(("music.previous", "music.play_pause", "music.music_stop", "music.next"),
                          geometry["music_transport"]))
    placements.update(zip(("music.mute", "music.repeat", "music.shuffle"),geometry["music_toggles"]))
    placements.update(zip((f"audio.{channel}.{step}" for channel in ("master", "effects", "music")
                           for step in ("down", "up")), geometry["audio_keys"]))
    entries, bindings, pictures, data, files = [], [], [], {}, []
    pending_images = {}
    for slot, entry in sorted(profile.items()):
        area = placements[slot]
        action = entry.get("action")
        summary = {"rect": area}
        if action:
            summary.update(action=action, hold_ms=1000 if action in ACTIONS or action.startswith("stream_") else 0)
        data[slot] = summary
        if slot.startswith("pack."):
            if "picture" in entry:
                summary.update(custom_picture=True,fit=entry.get("fit","contain"))
            continue
        label = slot.replace(".", "_")
        enum = "PL_SLOT_" + label.upper()
        if action:
            bindings.append(f"    [{enum}] = {NATIVE_ACTIONS[action]},\n")
        if "picture" in entry:
            width, height = area[2:]
            im = Image.new("RGBA", (width, height), "#080b08")
            raw = base64.b64decode(entry["picture"].split(",", 1)[1], validate=True)
            with Image.open(io.BytesIO(raw)) as supplied:
                original=supplied.convert("RGBA")
                if entry.get("fit")=="cover":
                    art=ImageOps.fit(original,(width,height),Image.Resampling.LANCZOS)
                else:
                    art=ImageOps.contain(original,(width,height),Image.Resampling.LANCZOS)
            im.alpha_composite(art, ((width-art.width)//2, (height-art.height)//2))
            im = im.convert("RGB")
            pending_images[slot] = (im,label)
            pictures.append(f"    [{enum}] = &pl_custom_{label},\n")
            summary.update(custom_picture=True,fit=entry.get("fit","contain"))
    formats,total = choose_profile_formats({key: value[0] for key, value in pending_images.items()})
    for slot,(im,label) in pending_images.items():
        storage=formats[slot]
        if storage=="RGB565":
            stride,raw,proof=im.width*2,rgb565(im),im
        else:
            stride,raw,proof=indexed_raster(im,int(storage[1:]))
        if len(raw)!=image_storage_bytes(im,storage):
            raise ValueError("Unexpected native button image storage size")
        entries.append(image_descriptor("pl_custom_"+label,im.size,"LV_COLOR_FORMAT_"+storage,stride,raw))
        path=dest/f"profile-{label.replace('_','-')}.png"
        proof.save(path)
        files.append(path)
        data[slot].update(picture_format=storage,picture_bytes=len(raw),picture_file=path.name)
    compact=sum(storage!="RGB565" for storage in formats.values())
    if compact:
        print(f"Native artwork budget: {compact} button picture(s) use compact palettes "
              f"({total:,} of {NATIVE_EXTRA_IMAGE_BUDGET:,} extra bytes).")
    output = [
        "/* Generated custom Native button bindings. */\n#pragma once\n#include \"button_profile.h\"\n",
        *entries,
        "static const pl_pack_binding_t pl_profile_bindings[PL_SLOT_OTHER_COUNT] = {\n",
        *(bindings or ["    PL_BIND_DEFAULT,\n"]),
        "};\nstatic const lv_image_dsc_t *const pl_profile_pictures[PL_SLOT_OTHER_COUNT] = {\n",
        *(pictures or ["    NULL,\n"]), "};\n",
    ]
    (dest / "pl_button_profile_assets.h").write_text("".join(output))
    if profile:
        (dest / "native-profile-manifest.json").write_text(
            json.dumps({"version":1,"slots":data,"additional_picture_bytes":total,
                        "additional_picture_limit":NATIVE_EXTRA_IMAGE_BUDGET,
                        "compact_picture_count":compact},indent=2)+"\n")
    return files


def capture_pack_state_proof(page, capture, destination):
    """Capture the editor's Pack control rehearsal states, not live equipment."""
    examples = [
        ("ready", "Ready"), ("locked", "Field Lock"),
        ("offline", "Link lost"), ("busy", "Request pending"),
        ("long", "Long status"),
    ]
    paper = Image.new("RGB", (665, 610), "#111816")
    ink = ImageDraw.Draw(paper)
    ink.text((12, 12), "PROTONLINK | Pack control rehearsal | No equipment connected",
             fill="#e6f5e9")
    for index, (state, label) in enumerate(examples):
        page.evaluate("""state => {
            screen='Pack'; selected=null; preview=true; grid=false; safe=false;
            rehearsalState=state; showReviewOverlay=true; render();
        }""", state)
        x, y = 12+218*(index % 3), 32+280*(index // 3)
        paper.paste(capture().resize((205,251),Image.Resampling.LANCZOS),(x,y))
        ink.text((x,y+255),label,fill="#b6dec2")
    page.evaluate("rehearsalState='ready'; showReviewOverlay=false; render();")
    paper.save(destination)
    return destination


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", type=Path, help="Saved editor JSON; default uses built-in design")
    ap.add_argument("--out", type=Path, default=ROOT/"firmware/main/generated")
    ap.add_argument("--chromium", help="Optional installed Chromium executable")
    ap.add_argument("--browser-out", type=Path, help="Write the same backgrounds, command states and geometry as a browser ES module")
    ap.add_argument("--audio-options", type=Path,
                    help="Override the project's 410 x 502 Audio Options artwork")
    ap.add_argument("--review-zip", type=Path, help="Write an editable visual handoff ZIP")
    ap.add_argument("--button-profile", type=Path,
                    help="Compile a v1 button profile, workshop JSON, or ProtonLink review ZIP")
    args = ap.parse_args()
    profile, profile_raw, review_source = {}, None, False
    if args.button_profile:
        if args.browser_out:
            ap.error("Use the simulator's profile import instead of --browser-out with a button profile")
        with args.button_profile.open("rb") as handle:
            header = handle.read(4)
            handle.seek(0)
            review_source = header == b"PK\x03\x04"
            profile_raw = handle.read((MAX_SHARE_FILE if review_source else MAX_WORKSHOP_FILE) + 1)
        if review_source:
            if args.project:
                ap.error("The review ZIP already contains its design; omit --project")
            profile_raw = read_share(profile_raw)
        profile = parse_native_profile(profile_raw)
    pack_profile = {slot[5:]: entry for slot, entry in profile.items() if slot.startswith("pack.")}
    canonical = ROOT/"tools/visual-editor/design.json"
    if not review_source and args.project is None and canonical.is_file():
        args.project = canonical
    args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=args.chromium)
        page = browser.new_page(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
        page.set_content(editor_html(), wait_until="load")
        starter = page.evaluate("() => JSON.parse(JSON.stringify(project))")
        if review_source:
            page.route("http*://**", lambda route: route.abort())
            page.evaluate("""async raw=>{
              if (!await readEditorDraft(raw,'Review share',beginEditorOpen()))
                throw Error('Invalid review source');
            }""",profile_raw.decode("utf-8-sig"))
            design = page.evaluate("() => JSON.parse(JSON.stringify(project))")
            validate_theme(design, starter)
        elif args.project:
            design = json.loads(args.project.read_text())
            validate_theme(design, starter)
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
        for action, entry in pack_profile.items():
            element = unique(items, "action", action)
            if "picture" in entry:
                element["buttonPicture"] = entry["picture"]
                element["buttonPictureFit"] = entry.get("fit","contain")
            if "action" in entry:
                element["buttonCommand"] = entry["action"]
        if pack_profile:
            page.evaluate("p => {project=p; screen='Pack'; selected=null; render();}", design)
        page.evaluate("""() => {
            screen='Pack'; selected=null; preview=true; grid=false; safe=false; showReviewOverlay=false; render();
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
        if args.review_zip:
            preview.save(args.out/"pack-preview.png")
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
               "#include \"button_profile.h\"\n",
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
                    if group=="command" and name in pack_profile and "action" in pack_profile[name]:
                        mapped = pack_profile[name]["action"]
                        info["profile_action"] = mapped
                        info["profile_hold_ms"] = 1000 if mapped in ACTIONS or mapped.startswith("stream_") else 0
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
        bindings = ["PL_BIND_DEFAULT" if "action" not in pack_profile.get(slot,{})
                    else NATIVE_ACTIONS[pack_profile[slot]["action"]] for slot in ACTIONS]
        out.append("static const pl_pack_binding_t pl_pack_bindings[PL_PACK_BUTTON_COUNT] = {"+
                   ", ".join(bindings)+"};\n")
        out.append("static const uint8_t pl_pack_picture_custom[PL_PACK_BUTTON_COUNT] = {"+
                   ", ".join("1" if picture_valid(e.get("buttonPicture")) else "0" for e in commands)+"};\n")
        out.append("static const lv_image_dsc_t *const pl_pack_command_images[3][3] = {\n")
        for a in ACTIONS:
            out.append("    {"+",".join("&pl_pack_"+a+"_"+s for s in ("normal","pressed","disabled"))+"},\n")
        out.append("};\n")
        (args.out/"pl_pack_assets.h").write_text("".join(out))
        (args.out/"pack-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
        (args.out/"design.json").write_text(json.dumps(design,indent=2)+"\n")
        audio_options_path = args.audio_options
        if audio_options_path is None and design.get("themeAudioOptions"):
            data = base64.b64decode(design["themeAudioOptions"].split(",",1)[1],validate=True)
            audio_options_path = args.out / "theme-audio-options.png"
            with Image.open(io.BytesIO(data)) as image:
                image.convert("RGB").save(audio_options_path)
        if audio_options_path is None:
            audio_options_path = Path(__file__).with_name("artwork") / "audio-options.png"
        geometry = approved_assets(page, design, capture, args.out, audio_options_path,
                                   review=bool(args.review_zip), profile=profile)
        picture_files = write_native_profiles(profile,geometry,{row["id"]: row for row in manifest["controls"]},args.out)
        if args.review_zip:
            profile_source = {}
            if profile_raw is not None:
                path = args.out / "button-profile.json"
                path.write_bytes(profile_raw)
                profile_source["source/button-profile.json"] = path
                profile_source["native-profile-manifest.json"] = args.out / "native-profile-manifest.json"
                proof = capture_pack_state_proof(page,capture,args.out / "pack-control-states.png")
                profile_source["proofs/pack-control-states.png"] = proof
                for image in picture_files:
                    profile_source[f"profiles/{image.name}"] = image
            with TemporaryDirectory() as temporary:
                review_editor = Path(temporary) / "visual-editor.html"
                review_editor.write_text(editor_html(),encoding="utf-8")
                write_review_kit(args.review_zip, args.out, manifest, {
                    **profile_source,
                    "source/design.json": args.out / "design.json",
                    "source/visual-editor.html": review_editor,
                    "source/artwork/audio-options.png": audio_options_path,
                    "README.md": Path(__file__).with_name("README.md"),
                })
        if args.browser_out:
            # Use the exact exported PNGs rather than reconstructing the design in HTML/CSS.
            # Stable semantic geometry excludes the editor's ephemeral element IDs.
            names = ["pack-background", *[f"pl_pack_{a}_{s}" for a in ACTIONS
                                          for s in ("normal", "pressed", "disabled")],
                     *[f"approved-{n}" for n in ("field_lock", "audio", "music", "more",
                                                 "stream", "sensors", "power", "audio_options",
                                                 "connection_tile", "connection_compact")]]
            data = {"version": 1, "width": W, "height": H,
                    "pack": {"controls": {c["id"]: c["rect"] for c in manifest["controls"]},
                             "bindings": {c["id"]: c["rect"] for c in manifest["bindings"]}},
                    "geometry": geometry,
                    "images": {name: "data:image/png;base64," +
                               base64.b64encode((args.out / (name + ".png")).read_bytes()).decode("ascii")
                               for name in names}}
            args.browser_out.parent.mkdir(parents=True, exist_ok=True)
            args.browser_out.write_text("// Generated by tools/visual-editor/export_pack.py; do not edit.\nexport const approvedAssets = " +
                                        json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
        browser.close()
    print("Generated Pack command states and eight supporting LVGL backgrounds.")


if __name__ == "__main__":
    main()
