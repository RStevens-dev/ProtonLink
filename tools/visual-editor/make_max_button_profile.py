"""Make a deterministic synthetic profile that fills the Native artwork budget."""
import argparse
import base64
import io
import json
from pathlib import Path

from PIL import Image

from native_button_profile import KNOWN_SLOTS


def power_test_profile(fixture):
    records = {entry["slot"]: dict(entry) for entry in fixture["buttons"]}
    art = Image.new("RGBA", (127, 199))
    art.putdata([((x * 7 + y * 5) % 256, (x * 3 + y * 9) % 256, (x * 11 + y) % 256, 255)
                 for y in range(199) for x in range(127)])
    output = io.BytesIO()
    art.save(output, format="PNG")
    picture = "data:image/png;base64," + base64.b64encode(output.getvalue()).decode()
    for slot in sorted(KNOWN_SLOTS):
        if not slot.startswith("pack."):
            records.setdefault(slot, {"slot": slot})["picture"] = picture
    return {**fixture, "buttons": list(records.values())}


def main():
    root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    fixture = root / "firmware/tests/fixtures/native-button-profile.json"
    profile = power_test_profile(json.loads(fixture.read_text()))
    with args.out.open("x") as out:
        json.dump(profile, out, indent=2)
        out.write("\n")
    print(f"Wrote {args.out} ({len(profile['buttons'])} customized slots)")


if __name__ == "__main__":
    main()

