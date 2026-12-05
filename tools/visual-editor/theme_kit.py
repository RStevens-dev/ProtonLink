"""Validate presentation-only themes and create portable review packs."""
import base64
import binascii
import io
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

SCREENS = ("Pack", "Field Lock", "Audio", "Music", "More", "Stream", "Sensors", "Power")
STATES = ("normal", "pressed", "disabled")
COMMANDS = ("start", "stop", "vent")
ART_URL = re.compile(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})", re.I)
ELEMENT_ID = re.compile(r"[a-zA-Z0-9_-]+")
FUNCTIONAL = ("action", "target", "binding", "sliderChannel", "sliderLink", "streamSelection")


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def contract(elements):
    """Ignore appearance and editor-generated IDs; retain bound geometry and semantics."""
    slider_roles = {e["id"]: e["sliderChannel"] for e in elements if e.get("sliderChannel")}
    result = []
    for e in elements:
        if any(e.get(k) for k in FUNCTIONAL):
            result.append((
                e["type"], tuple(e[k] for k in ("x", "y", "w", "h")), e.get("visible", True),
                e.get("hold", 0), e.get("action"), e.get("target"), e.get("binding"),
                e.get("sliderChannel"), slider_roles.get(e.get("sliderLink")),
                e.get("sliderDelta"), e.get("streamSelection"),
            ))
    return result


def validate_theme(design, reference, *, allow_editor_rig_tags=False):
    if (design.get("width"), design.get("height"), design.get("version")) != (410, 502, 1):
        raise ValueError("Expected editor v1 project at 410 x 502")
    screens = {s["name"]: s["els"] for s in design["screens"]}
    if len(screens) != len(design["screens"]) or not set(SCREENS) <= screens.keys():
        raise ValueError("Theme must contain each approved screen once")
    original = {s["name"]: s["els"] for s in reference["screens"]}
    for name in SCREENS:
        elements = screens[name]
        ids = [e["id"] for e in elements]
        if (any(not isinstance(i, str) or not ELEMENT_ID.fullmatch(i) for i in ids)
                or len(ids) != len(set(ids))):
            raise ValueError(f"{name}: invalid or duplicate layer ID")
        for e in elements:
            x, y, w, h = (e[k] for k in ("x", "y", "w", "h"))
            if not allow_editor_rig_tags and e.get("rigVisibility", "all") != "all":
                raise ValueError(f"{name}: generation display tags are Editor-only; use All rigs before exporting watch assets.")
            origin = e.get("layoutOrigin")
            original_art = origin.get("art") if isinstance(origin, dict) else None
            if e.get("customLayer") or "touchBounds" in e or (origin is not None and (not isinstance(original_art, dict) or
                    (x, y, w, h) != tuple(original_art.get(k) for k in ("x", "y", "w", "h")))):
                raise ValueError(f"{name}: custom layout geometry is Editor-only. Reset original geometry before exporting watch assets.")
            if (any(type(n) is not int for n in (x, y, w, h)) or min(x, y) < 0 or
                    min(w, h) <= 0 or x+w > 410 or y+h > 502):
                raise ValueError(f"{name}: layer is outside the 410 x 502 canvas")
        if contract(elements) != contract(original[name]):
            raise ValueError(f"{name}: a theme may not change bound controls, geometry, holds or telemetry")

    art = design.get("themeArt", {})
    if not isinstance(art, dict) or set(art) - {slug(s) for s in SCREENS}:
        raise ValueError("Use only approved screen names for replacement artwork")
    artwork = dict(art)
    if "themeAudioOptions" in design:
        artwork["audio-options"] = design["themeAudioOptions"]
    for screen, source in artwork.items():
        match = ART_URL.fullmatch(source) if isinstance(source, str) else None
        if not match or len(match[2]) > 2_666_668:
            raise ValueError(f"{screen}: invalid or oversized raster artwork")
        try:
            data = base64.b64decode(match[2], validate=True)
            with Image.open(io.BytesIO(data)) as im:
                if im.size != (410, 502) or im.format.lower() != match[1].lower():
                    raise ValueError(f"{screen}: expected matching 410 x 502 PNG, JPEG or WebP")
                im.verify()
        except (OSError, binascii.Error) as exc:
            raise ValueError(f"{screen}: unreadable raster artwork") from exc


def write_review_kit(destination, exported, pack, inputs):
    """Put stable user-facing names in the ZIP without renaming runtime keys."""
    previews = {slug(name): f"{slug(name)}-preview.png" for name in SCREENS}
    backgrounds = {slug(name): ("pack-background.png" if name == "Pack"
                   else f"approved-{slug(name).replace('-', '_')}.png") for name in SCREENS}
    backgrounds.update({"audio-options": "approved-audio_options.png",
                        "connection-tile": "approved-connection_tile.png",
                        "connection-compact": "approved-connection_compact.png"})
    manifest = {"schema_version": 1, "canvas": [410, 502], "screens": {}, "controls": {}}
    images = {}
    for screen, source in backgrounds.items():
        named = f"assets/{screen}-background.png" if not screen.startswith("connection-") else f"assets/{screen}.png"
        images[named] = exported / source
        manifest["screens"][screen] = {"artwork": named}
        if screen in previews:
            preview_name = "previews/" + previews[screen]
            images[preview_name] = exported / previews[screen]
            manifest["screens"][screen]["preview"] = preview_name

    controls = {control["id"]: control for control in pack["controls"]}
    for action in COMMANDS:
        names = {state: f"assets/pack-{action}-button-{state}.png" for state in STATES}
        for state, name in names.items():
            images[name] = exported / f"pl_pack_{action}_{state}.png"
        manifest["controls"][f"pack.{action}-button"] = {
            "action": action, "hold_ms": controls[action]["hold_ms"],
            "rect": controls[action]["rect"], "states": names,
        }
        if "profile_action" in controls[action]:
            manifest["controls"][f"pack.{action}-button"].update({
                "profile_action": controls[action]["profile_action"],
                "profile_hold_ms": controls[action]["profile_hold_ms"],
            })
    if "source/button-profile.json" in inputs:
        manifest["native_button_profile"] = "source/button-profile.json"
    if "proofs/pack-control-states.png" in inputs:
        manifest["pack_state_proof"] = "proofs/pack-control-states.png"
    manifest["bindings"] = {
        f"pack.{slug(binding['id'])}": {"binding": binding["id"], "rect": binding["rect"]}
        for binding in pack["bindings"]
    }

    canvas = Image.new("RGB", (4*225, 2*282), "#111816")
    draw = ImageDraw.Draw(canvas)
    for i, (screen, file) in enumerate(previews.items()):
        x, y = (i % 4)*225 + 10, (i // 4)*282 + 10
        with Image.open(exported / file) as frame:
            canvas.paste(frame.resize((205, 251), Image.Resampling.LANCZOS), (x, y))
        draw.text((x, y + 255), screen, fill="#eeebd9")
    buffer = io.BytesIO()
    canvas.save(buffer, "PNG")

    manifest["review_sheet"] = "preview-sheet.png"
    manifest["editable_project"] = "source/design.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
        archive.writestr("preview-sheet.png", buffer.getvalue())
        for name, path in {**inputs, **images}.items():
            archive.write(path, name)
