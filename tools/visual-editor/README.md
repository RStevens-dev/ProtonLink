# ProtonLink visual theme kit

This kit changes the artwork on the watch and its simulators, not the GPStar
pack's settings, lights, commands or firmware. The default look is the
approved industrial Beta 1 artwork.

## Download the editable kits

- **`ProtonLink-Theme-Template.zip`** is a standalone neutral starting point.
  Open `visual-editor.html` after unzipping. It includes editable SVGs, a
  410 × 502 project, geometry overlays, and a quick-start guide.
- **`ProtonLink-Editable-Theme-Packs.zip`** includes all eight presets as
  editable projects, including the neutral template. Use the bundled
  offline editor to open `packs/<theme-id>/source/design.json`. Alternates
  have SVG masters; the original uses editable project layers and raster
  references. Each pack includes a manifest and preview sheet.

Look for these ZIP names in [releases](https://github.com/RStevens-dev/ProtonLink/releases)
that advertise editable kits. For development builds, the
[Theme kits workflow](https://github.com/RStevens-dev/ProtonLink/actions/workflows/theme-kits.yml)
produces the ZIPs as run artifacts (a GitHub sign-in may be required).
You can also build both ZIPs with this command after installing the
[build dependencies](#build-and-review-from-a-checkout):

```sh
python tools/visual-editor/build_editable_theme_packs.py --out build/theme-kits
```

## Switch built-in artwork

Open the standalone **ProtonLink Visual Editor** ZIP, keep its JS files beside
`visual-editor.html`, and use **Artwork preset**. Each theme keeps a separate
draft in the current tab. **Save project** before closing the tab. Themes
include the original, both sets of alternates, and the Creator Template.
The editor runs offline; themes never talk to equipment. Saved presets carry
Audio Options artwork too, unless the exporter receives an explicit
`--audio-options` override.

In the browser simulator, **Watch artwork** switches the display without
altering equipment status, Field Lock, or the current watch page. The choice
is saved per browser. The layouts, commands, and holds stay fixed. Native
watch artwork still requires a rebuild.

## Edit without building

1. Open `source/visual-editor.html` in Chrome or Edge. In a source checkout,
   open `tools/visual-editor/index.html` instead.
2. Choose **Open project** and load `source/design.json` (or the checkout's
   `tools/visual-editor/design.json`). Save a working copy rather than editing
   generated files.
3. Select Pack, Field Lock, Audio, Music, More, Stream, Sensors or Power.
   Select a layer to change colors, or use **Replace color** to apply an exact
   hex swap across layer background, foreground and border values. This does
   not recolor raster art. Use **Replace screen art** to import a new 410 × 502
   PNG, JPEG or WebP under 2 MB for the selected screen. The image is embedded
   in your project, so you can share one file. Use **Undo** to revert.
4. Preview the screen and use **Save project** to download the edited JSON.
   Functional touch geometry, navigation, telemetry and hold times must remain
   as shipped. Keep warning text legible and leave live readout areas clear.
   Other editor pages are prototypes, not the source for native utility screens.
5. Use `preview-sheet.png` and `manifest.json` to review a kit. For untouched
   reference material, use `assets/`; those are rendered exports, not masters.

The approved layered branding SVG is separate and is not included in the repo.
Audio Options still uses separate fixed-size raster artwork; if retheming it,
keep its text and touch layout aligned. Connection tiles derive from the
supporting artwork and are not separate editor screens.

## Build and review from a checkout

Install the build's Python dependencies and Chromium once:

```sh
python -m pip install playwright==1.51.0 Pillow==11.2.1
python -m playwright install chromium
```

From the repository root:

```sh
python tools/visual-editor/export_pack.py \
  --project path/to/protonlink-design.json \
  --out build/my-theme \
  --browser-out build/my-theme/approved-assets.js \
  --review-zip build/protonlink-visuals-my-theme.zip
```

Omit `--project` for the checked-in default. Use `--audio-options` to pass
a matching 410 × 502 raster master for that screen. For a full custom build,
use `--out firmware/main/generated` for native firmware and
`--browser-out simulator/approved-assets.js` for the browser sandbox,
in your own checkout. Firmware changes require a rebuild and flash, not
just copying the ZIP. Take simulator and watch screenshots before shipping
new art; preview rendering is not a physical touch or legibility test.

## Asset names

- Screen IDs use lowercase kebab-case: `field-lock`, `audio-options`.
- Layer IDs begin with the screen name: `pack-start-button`.
- Manifest control IDs are namespaced: `pack.start-button`; the runtime
  action is still `start`.
- PNG command states append `-normal`, `-pressed` or `-disabled`, for example
  `pack-start-button-pressed.png`. Holding and pending remain runtime overlays.
- Use `protonlink-visuals-<version-or-theme>.zip` for handoffs. Only rename your
  working source and the ZIP; do not change action IDs or runtime asset keys.

## Original alternate artwork

See [the three alternate packs](ALTERNATE_THEMES.md) to build or swap in
Transit Dispatch, Cryogenic Response, or Containment Forge.

The [retro style set](REQUESTED_STYLES.md) adds Ghostbusters ’95 (MS Paint style), Slimed Style,
and Digital Field '84 as independent swap-in packs.

Making your own skin? Use the [creator template guide](CREATOR_TEMPLATE.md).
Generate the neutral kit with
`python tools/visual-editor/build_creator_template.py --out build/theme-template`.

To regenerate the built-in catalog after changing an approved design, run
`python tools/visual-editor/build_theme_catalog.py --work build/theme-catalog`.
Commit the generated `simulator/theme-<id>.js` files. To package the offline
editor locally, run `python tools/visual-editor/build_editor_release.py
--out build/ProtonLink-Visual-Editor.zip` on one command line.

Regenerate the README proof sheets from the checked-in simulator artwork
with `python tools/visual-editor/build_theme_proof_sheets.py`. The proof
sheets show the Pack artwork and normal button plates, not live telemetry.
