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

Status: branch setup and functional migration only; artwork export, renderer, bindings, editor check-in and regression repairs are not complete. Do not flash as a finished Alpha 2.0 release.
