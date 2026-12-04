# ProtonLink 2.0 Beta — Asset-driven interface

The asset-driven beta was integrated into main via PR #20. Manual styling is superseded; PR #19 was closed without merging. The Alpha 1.4 archive (77e63199a541dfef2f5431380aecda3d196f6342) and hardware recovery Alpha 1.2 (a21a0fe1548c0645c43f88d5d792158a60dac5b9) are preserved by the [history-tag migration](BRANCH_AUDIT.md). Future work uses temporary branches from main.

## Baseline
Start with the physically exercised Alpha 1.2 revision. Its native watch build and browser regression passed, but native desktop regression failed. Port non-UI battery and RSSI support from the archived branch; the PMIC reading is not yet verified. Preserve Field Lock, reconnect grace, existing connection/USB configuration, GPStar API, catalog, capability and command guards. Do not reuse manual Alpha 1.4 styling as the visual authority.

## Shared source of truth
The existing offline ProtonLink Visual Editor is the design authority. Its JSON project has a 410 x 502 portrait canvas. Next, extend export to emit raster artwork plus a versioned manifest: screen, stable element ID, geometry, visual-state assets, live telemetry binding, and action ID. Keep editable project JSON and artwork in version control. Use lossless native RGB565 conversion with explicit stride/byte order; transparent assets require an appropriate alpha format. Browser and desktop preview consume the same exported artwork. The current editor's basic C export is not the production pipeline.

## Pack pilot
Export the actual Pack artwork, not a manually reconstructed approximation. Separate decorative/static graphics from live labels, button states, and progress. Bind start/stop/vent to existing guarded actions, retaining 1-second hold, cancellation on release/movement/link loss/page change, no automatic replay, and telemetry confirmation. The 2-second Field Lock remains. UI assets cannot grant authorization. Unknown readings must never be fabricated. Preserve disabled/pressed/holding/pending/selected distinctions.

## Release gates
- 410 x 502 editor and native rendered screenshots, compared at identical fixture state and color format.
- Rounded corner safety, large touch targets, no clipping; test all button states.
- Desktop pointer regressions and browser regression, firmware compile, flash partition size and memory budget.
- Confirm Wi-Fi, battery and touch on real hardware; test live commands only on a controlled bench.
- Migrate remaining screens only after the Pack pilot matches the approved artwork.
- No merge to main before visual parity, green checks and user approval.

The 2.0 beta uses 16 native screens. Release automation runs browser regressions, Apple Silicon and Intel Mac build and smoke tests, and an ESP32-S3 firmware build before publishing a GitHub prerelease. The watch image enables supported commands and ships with blank connection defaults. Physical watch testing remains open.

## Build and edit the Pack pilot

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
