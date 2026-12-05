# How ProtonLink draws the watch interface

The industrial Beta 1 design is the reference for the 410 × 502 watch.
The browser simulator has one watch renderer. The physical watch and Mac
simulator share an LVGL interface. The older manual and alpha layouts aren't
available as alternate modes.

## Shared source of truth

The offline Visual Editor stores the layout. Backgrounds and button-state
images supply the artwork; the app draws live labels and binds controls to
actions. Keep these separate so new artwork doesn't change the controls or
show made-up readings. The Python exporter generates the browser assets and
native headers. The editor's legacy C export isn't used for production
builds. Equipment commands still go through the same checks.

## Visual acceptance

Compare the browser, Mac, and physical watch on the same screen with the
same equipment state. Check rounded corners, legibility, touch targets, Field
Lock, and the cues for pressed, pending, disabled, and selected controls.
A warning should be recognizable without color, and missing telemetry should
never look like a reading.

Use the physical watch to check touch, display, and battery behavior. Simulator
results don't cover those checks. See the [release checklist](ROADMAP.md).

## Generate and edit the artwork

Start with the [visual theme kit](../tools/visual-editor/README.md). The
checked-in `tools/visual-editor/design.json` is the approved layered layout.
Use **Replace screen art** for 410 × 502 backgrounds and **Replace color**
for matching colors in editable layers. You can retheme Pack and seven other
screens. The exporter rejects changes to bound controls, geometry, hold
times, and telemetry. Original Beta 1 remains the default.

The watch workflow uses pinned versions of Playwright and Pillow to generate
the native headers. Its visual review ZIP contains the offline editor, the
editable project, a separate Audio Options image, named exports, a manifest,
and a preview sheet. The owner-supplied branding SVG is a different file;
see [Branding](BRANDING.md).

From the repository root, export the browser assets alongside the native art:

```sh
python tools/visual-editor/export_pack.py --browser-out simulator/approved-assets.js
```

Commit the regenerated browser module when the editor project or exporter
changes. GitHub Pages and the local bridge use this checked-in file. It
contains artwork and layout data, not equipment commands.

## Browser visual parity

The browser draws the same exported backgrounds, command-state images, and
button geometry used by the watch. Its own code supplies live readings and
guarded controls. **Watch artwork** changes the look of the published Beta 1
layout, not the layout or controls. If the artwork can't load, watch controls
are disabled. The Mac simulator is the better reference for exact firmware
behavior; native utility screens and LVGL rendering still differ in places.

- **Connection:** The browser opens its local bridge tools without
  unlocking or starting a connection. It can't edit the watch's Wi-Fi
  credentials or run the watch's Wi-Fi discovery.
- **Display:** Swipe navigation works and is saved in the browser. Face
  selection, dynamic faces, PKE contact labels, and the Electronic Marquee
  palette are native-only and disabled in the browser menu. Browser
  presentation controls are separate from watch settings.
- **Track library:** Search and Track Tools are separate watch screens.
  Search and local title edits work within the simulated watch. File import,
  profiles, and playlist management use the browser's local panels. The
  browser doesn't save live title overrides, so editing, import, and profile
  actions are disabled in live mode. Track title sync still uses the existing
  read-only discovery path.

Old preferences can't bring back a retired screen. The old renderer's
handlers and continuous face animation no longer run.
