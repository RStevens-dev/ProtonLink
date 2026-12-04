# ProtonLink 2.0 Beta — Asset-driven interface

The approved Beta 1 artwork is the design reference. The browser has one
watch renderer, and the native watch and Mac share the LVGL UI. The earlier
manual and alpha layouts are historical, not alternate user modes.

## Shared source of truth

Use the offline visual editor on the 410 × 502 canvas. Keep the static
backgrounds, state images, live labels and action bindings separate. The
exporter produces the native artwork/header and the browser asset module;
the editor's simple C export is not the production pipeline. Equipment
writes still pass through the existing command checks.

## Visual acceptance

Compare browser, native Mac and physical watch at the same fixture state.
Check rounded corners, text legibility, touch targets, Field Lock and command
state cues without relying only on color. Verify pending, disabled and
selected states, and confirm that lost telemetry never looks like a known
reading. Mac and browser checks do not establish watch touch, battery or
display performance. See [release gates](ROADMAP.md).

## Generate and edit the artwork

Open `tools/visual-editor/index.html` in Chrome or Edge. Use Export asset project to save the editable JSON. Preserve the existing start/stop/vent action IDs and 1000 ms holds, four dock targets and two live bindings. To make an edited design the build source, commit the exported JSON as `tools/visual-editor/design.json`. Until that file exists the editor's built-in starter design is used. Native builds require the generated header; CI renders it with pinned Playwright and Pillow dependencies before compiling.

Local development:
```sh
python -m pip install playwright==1.51.0 Pillow==11.2.1
python -m playwright install chromium
python tools/visual-editor/export_pack.py
```
The exporter also accepts `--project path/to/design.json`, `--chromium /path/to/chromium` and `--out directory`. Default output is firmware/main/generated/. The generated assets are build products; do not manually edit the header. Build workflow artifacts retain the 410 x 502 preview, background, PNG command states, manifest, project JSON, and generated C header. Native image-based screens reuse the exported backgrounds and control geometry.

## Browser visual parity

The browser's approved mode uses the same exported PNG backgrounds, command-state images and geometry as native firmware, with existing browser telemetry and guarded command callbacks overlaid. The sole supported browser watch layout is the published v2.0.0-beta.1 design. There is no legacy layout switch or fallback. Artwork load failures disable watch controls. Offline Connection entry points use native artwork and open the browser bridge tools without unlocking or initiating a connection. The browser does not edit the physical watch Wi-Fi credentials or perform native Wi-Fi discovery. Native utility pages and LVGL-specific rendering are not yet pixel-identical; do not claim complete parity until verified. The native Mac simulator remains the reference for exact firmware interaction.

Generate the browser asset module together with the native images:
```sh
python tools/visual-editor/export_pack.py --browser-out simulator/approved-assets.js
```

The generated ES module contains no executable equipment actions and is committed for static GitHub Pages and the loopback bridge. Regenerate it whenever the editor project or export processing changes.

The browser Display menu uses the native Beta 1 row layout. Swipe navigation is functional and saved locally; face selection, dynamic faces, PKE contact labels and marquee palette are explicitly disabled as native-only until supported by the approved renderer. Obsolete side-panel face and ambient controls are removed; browser presentation inspection is separate from watch settings.

The browser library uses separate Search and Track Tools screens with native row geometry. Search and local title editing run within the watch; browser file import, profiles and playlist management open existing local panels. Live title overrides are not persisted by this browser implementation, so live editing/import/profile actions are disabled. Device title sync uses the existing read-only discovery path.

The retired browser renderer, its event handlers and continuous face animation loop have been removed from the runtime entry point. Saved preferences from old layouts cannot select an obsolete screen. Reusable command guards, compatibility/backup parsing and native assets remain separate; unused historical styles and tested pure helpers are not part of this runtime cleanup.
