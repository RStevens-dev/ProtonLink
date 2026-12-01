# ProtonLink Alpha 2.0 — Asset-driven interface

Active development: feature/asset-driven-ui.
Manual styling is superseded; PR #19 is closed without merging.
Archive: archive/controller-v2-alpha-1.4 at 77e63199a541dfef2f5431380aecda3d196f6342.
Hardware recovery: recovery/alpha-1.2 at a21a0fe1548c0645c43f88d5d792158a60dac5b9.
Main and feature/web-flasher are unaffected.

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

Status: Pack pilot implementation is committed, including the original editor, explicit live bindings, Chromium RGB565 exporter, generated asset manifest, three command-state image variants, and native renderer. Local browser export and asset integrity checks passed. Native compilation, screenshot parity, desktop/browser regressions, memory budget, and hardware validation remain open. The remaining screens still use the earlier UI. Do not flash as a finished Alpha 2.0 release.


## Build and edit the Pack pilot

Open `tools/visual-editor/index.html` in Chrome or Edge. Use Export asset project to save the editable JSON. Preserve the existing start/stop/vent action IDs and 1000 ms holds, four dock targets and two live bindings. To make an edited design the build source, commit the exported JSON as `tools/visual-editor/design.json`. Until that file exists the editor's built-in starter design is used. Native builds require the generated header; CI renders it with pinned Playwright and Pillow dependencies before compiling.

Local development:
```sh
python -m pip install playwright==1.51.0 Pillow==11.2.1
python -m playwright install chromium
python tools/visual-editor/export_pack.py
```
The exporter also accepts `--project path/to/design.json`, `--chromium /path/to/chromium` and `--out directory`. Default output is firmware/main/generated/. The generated assets are build products; do not manually edit the header. Build workflow artifacts retain the 410 x 502 preview, background, PNG command states, manifest, project JSON, and generated C header. Only the Pack page consumes the exported artwork in this pilot.
