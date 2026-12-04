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

Open the [visual theme kit guide](../tools/visual-editor/README.md) for the
offline editor, editable project, naming scheme and review ZIP. The checked-in
`tools/visual-editor/design.json` is the approved layered watch layout.
Use **Replace screen art** for 410 × 502 raster backgrounds and **Replace
color** for project-wide layer color changes. The original artwork remains the
default. The exporter takes themes for Pack and seven supporting screens,
while rejecting changes to bound controls, geometry, holds and telemetry.

Native builds require the generated headers; CI renders them with pinned
Playwright and Pillow. The watch workflow also produces a visual review ZIP.
It includes an offline editor, the editable working project, the separate
Audio Options image, named exports, a manifest and a contact sheet. See
[branding provenance](BRANDING.md) for the separate owner-supplied SVG.

## Browser visual parity

The browser's approved mode uses the same exported PNG backgrounds, command-state images and geometry as native firmware, with existing browser telemetry and guarded command callbacks overlaid. The sole supported browser watch layout is the published v2.0.0-beta.1 layout. The browser theme picker swaps artwork on that layout only; it does not restore the retired renderer. Artwork load failures disable watch controls. Offline Connection entry points use native artwork and open the browser bridge tools without unlocking or initiating a connection. The browser does not edit the physical watch Wi-Fi credentials or perform native Wi-Fi discovery. Native utility pages and LVGL-specific rendering are not yet pixel-identical; do not claim complete parity until verified. The native Mac simulator remains the reference for exact firmware interaction.

Generate the browser asset module together with the native images:
```sh
python tools/visual-editor/export_pack.py --browser-out simulator/approved-assets.js
```

The generated ES module contains no executable equipment actions and is committed for static GitHub Pages and the loopback bridge. Regenerate it whenever the editor project or export processing changes.

The browser Display menu uses the native Beta 1 row layout. Swipe navigation is functional and saved locally; face selection, dynamic faces, PKE contact labels and marquee palette are explicitly disabled as native-only until supported by the approved renderer. Obsolete side-panel face and ambient controls are removed; browser presentation inspection is separate from watch settings.

The browser library uses separate Search and Track Tools screens with native row geometry. Search and local title editing run within the watch; browser file import, profiles and playlist management open existing local panels. Live title overrides are not persisted by this browser implementation, so live editing/import/profile actions are disabled. Device title sync uses the existing read-only discovery path.

The retired browser renderer, its event handlers and continuous face animation loop have been removed from the runtime entry point. Saved preferences from old layouts cannot select an obsolete screen. Reusable command guards, compatibility/backup parsing and native assets remain separate; unused historical styles and tested pure helpers are not part of this runtime cleanup.
