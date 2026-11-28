"""Verify the native routes and the representative status fixture against GPStar source."""

import json
from pathlib import Path
import re
import sys


root = Path(__file__).resolve().parents[1]
attenuator = Path(sys.argv[1]) / "source" / "Attenuator" / "include"
routing = (attenuator / "Webrouting.h").read_text()
handlers = (attenuator / "Webhandler.h").read_text()

routes = set(re.findall(r'addSimpleRoute\("([^"]+)", HTTP_PUT', routing))
native_paths = set()
for filename in ("control.c", "options.c", "network.c"):
    source = (root / "firmware" / "main" / filename).read_text()
    native_paths.update(re.findall(r'"(/(?:pack|music|volume)/[^"?]+)(?:\?[^"]*)?"', source))
native_paths = {path for path in native_paths if not path.endswith("/")}
missing = native_paths - routes
if missing:
    raise SystemExit(f"Native PUT routes missing in GPStar: {sorted(missing)}")

get_routes = set(re.findall(r'addSimpleRoute\("([^"]+)", HTTP_GET', routing))
expected_get = {"/status", "/config/device", "/config/pack", "/settings/pack", "/openapi.json"}
if expected_get - get_routes:
    raise SystemExit(f"Discovery GET routes missing in GPStar: {sorted(expected_get - get_routes)}")
track_handler = handlers.split("void handleSelectMusicTrack(", 1)[1].split("\nvoid ", 1)[0]
if 'getParam("track")' not in track_handler:
    raise SystemExit("GPStar track selection query parameter changed")

status_function = handlers.split("String getEquipmentStatus() {", 1)[1].split("String getWifiSettings()", 1)[0]
status_fields = set(re.findall(r'jsonBody\["([^"]+)"\]', status_function))
fixture = json.loads((root / "tests" / "fixtures" / "gpstar-v6.2.2-status.json").read_text())
if status_fields != set(fixture):
    raise SystemExit(f"GPStar status fixture does not match source: {sorted(status_fields ^ set(fixture))}")

print(f"Verified {len(native_paths)} native PUT routes and {len(status_fields)} status fields")
