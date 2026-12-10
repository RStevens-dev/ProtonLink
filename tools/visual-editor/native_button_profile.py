"""Validate a v1 editor profile for the native fixed control slots."""
import base64
import binascii
import io
import json
import re

from PIL import Image

PACK_SLOTS = ("start", "stop", "vent")
STREAMS = ("proton", "stasis", "slime", "meson", "spectral", "halloween", "christmas", "custom")
MUSIC = ("previous", "next", "play_pause", "music_stop")
OPTIONS = ("mute_toggle", "repeat_toggle", "shuffle_toggle",
           "sound_theme_1984", "sound_theme_1989", "sound_theme_2021", "sound_theme_2024")
VOLUMES = tuple(f"volume_{channel}_{step}" for channel in ("master", "effects", "music") for step in ("down", "up"))
ACTIONS = {action: "PL_BIND_" + action.upper()
           for action in (*PACK_SLOTS, *MUSIC, *OPTIONS, *VOLUMES, *("stream_" + name for name in STREAMS))}
KNOWN_SLOTS = ({f"pack.{name}" for name in PACK_SLOTS}
               | {f"music.{name}" for name in (*MUSIC, "mute", "repeat", "shuffle")}
               | {f"stream.{name}" for name in STREAMS}
               | {f"audio.{channel}.{step}" for channel in ("master", "music", "effects")
                  for step in ("down", "up")})
MAX_FILE = 8_000_000
MAX_WORKSHOP_FILE = 16_000_000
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
    if len(raw) > MAX_WORKSHOP_FILE:
        raise ValueError("Button profile or workshop bundle exceeds 16 MB")
    doc = json.loads(raw)
    is_workshop = isinstance(doc, dict) and doc.get("format") == "protonlink-workshop"
    if is_workshop:
        project = doc.get("project")
        if (set(doc) != {"format", "version", "project", "buttonProfile"} or
                type(doc["version"]) is not int or doc["version"] != 1 or not isinstance(project, dict) or
                (project.get("version"), project.get("width"), project.get("height")) != (1, 410, 502) or
                not isinstance(project.get("screens"), list)):
            raise ValueError("Unsupported workshop bundle")
        # The native button compiler deliberately does not render the nested editor source.
        doc = doc["buttonProfile"]
    if (len(json.dumps(doc, separators=(",", ":")).encode()) if is_workshop else len(raw)) > MAX_FILE:
        raise ValueError("Button profile exceeds 8 MB")
    if (not isinstance(doc, dict) or set(doc) != {"format", "version", "buttons"}
            or doc["format"] != "protonlink-button-profile"
            or type(doc["version"]) is not int or doc["version"] != 1
            or not isinstance(doc["buttons"], list)
            or not 1 <= len(doc["buttons"]) <= len(KNOWN_SLOTS)):
        raise ValueError("Unsupported or empty button profile")
    slots = {}
    for entry in doc["buttons"]:
        if (not isinstance(entry, dict) or set(entry) - {"slot", "action", "picture", "fit"}
                or not isinstance(entry.get("slot"), str) or entry["slot"] not in KNOWN_SLOTS
                or entry["slot"] in slots):
            raise ValueError("Unknown or repeated button slot")
        slot = entry["slot"]
        if "action" in entry and (not isinstance(entry["action"], str) or entry["action"] not in ACTIONS):
            raise ValueError("Unsupported GPStar action")
        if "picture" in entry and not picture_valid(entry["picture"]):
            raise ValueError("Invalid button picture")
        if "fit" in entry and ("picture" not in entry or entry["fit"] not in ("contain","cover")):
            raise ValueError("Invalid button picture fit")
        if "picture" not in entry and "action" not in entry:
            raise ValueError("Button has no custom action or picture")
        slots[slot] = entry
    return slots
