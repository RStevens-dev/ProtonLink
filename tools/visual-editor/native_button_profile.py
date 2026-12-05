"""Validate a v1 editor profile and select the native Pack control slots."""
import base64
import binascii
import io
import json
import re

from PIL import Image

PACK_SLOTS = ("start", "stop", "vent")
STREAMS = ("proton", "stasis", "slime", "meson", "spectral", "halloween", "christmas", "custom")
MUSIC = ("previous", "next", "play_pause", "music_stop")
ACTIONS = {action: "PL_BIND_" + action.upper()
           for action in (*PACK_SLOTS, *MUSIC, *("stream_" + name for name in STREAMS))}
KNOWN_SLOTS = ({f"pack.{name}" for name in PACK_SLOTS}
               | {f"music.{name}" for name in MUSIC}
               | {f"stream.{name}" for name in STREAMS}
               | {f"audio.{channel}.{step}" for channel in ("master", "music", "effects")
                  for step in ("down", "up")})
MAX_FILE = 8_000_000
PNG_URL = re.compile(r"data:image/png;base64,(iVBORw0KGgo[A-Za-z0-9+/]*={0,2})")


def picture_valid(value):
    if not isinstance(value, str) or len(value) > 1_500_000:
        return False
    match = PNG_URL.fullmatch(value)
    if not match:
        return False
    try:
        data = base64.b64decode(match[1], validate=True)
        with Image.open(io.BytesIO(data)) as image:
            if image.format != "PNG" or not (0 < image.width <= 410 and 0 < image.height <= 502):
                return False
            image.verify()
    except (OSError, binascii.Error, SyntaxError, ValueError, Image.DecompressionBombError):
        return False
    return True


def parse_native_profile(raw):
    if len(raw) > MAX_FILE:
        raise ValueError("Button profile exceeds 8 MB")
    doc = json.loads(raw)
    if (not isinstance(doc, dict) or set(doc) != {"format", "version", "buttons"}
            or doc["format"] != "protonlink-button-profile"
            or type(doc["version"]) is not int or doc["version"] != 1
            or not isinstance(doc["buttons"], list)
            or not 1 <= len(doc["buttons"]) <= len(KNOWN_SLOTS)):
        raise ValueError("Unsupported or empty button profile")
    seen, pack = set(), {}
    for entry in doc["buttons"]:
        if (not isinstance(entry, dict) or set(entry) - {"slot", "action", "picture"}
                or not isinstance(entry.get("slot"), str) or entry["slot"] not in KNOWN_SLOTS
                or entry["slot"] in seen):
            raise ValueError("Unknown or repeated button slot")
        slot = entry["slot"]
        seen.add(slot)
        if "action" in entry and (not isinstance(entry["action"], str) or entry["action"] not in ACTIONS):
            raise ValueError("Unsupported GPStar action")
        if "picture" in entry and not picture_valid(entry["picture"]):
            raise ValueError("Invalid button picture")
        if "picture" not in entry and "action" not in entry:
            raise ValueError("Button has no custom action or picture")
        if slot.startswith("pack."):
            pack[slot[5:]] = entry
    if not pack:
        raise ValueError("Native profiles currently need at least one Pack button")
    return pack, len(seen)-len(pack)
