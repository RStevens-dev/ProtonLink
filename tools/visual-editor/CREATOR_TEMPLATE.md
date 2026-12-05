# Make a ProtonLink theme

Start with a neutral version of the watch interface. You can replace the
art on eight watch screens plus Audio Options. The kit doesn't change
your GPStar equipment.

## Start here

1. Unzip the whole kit and open `preview-sheet.png` to see the starting
   artwork. Keep an untouched copy of `source/design.json`.
2. In Inkscape or another SVG editor, open a screen under
   `source/editable-art/`. Add the matching SVG from `guides/` as a
   separate layer and lock it. Amber boxes mark fixed touch targets, blue
   marks live readings, and violet marks interactive areas such as the audio
   faders. The dashed edge is a reference for the rounded case, not a touch
   target. Some areas are shared between online and offline states.
3. Edit the artwork. Hide or remove the guide layer, then export a
   410 × 502 PNG. Keep control labels readable and leave room for live
   values, warnings, and connection indicators instead of drawing them
   into the background.
4. Open the bundled `visual-editor.html` in Chrome or Edge. It starts with
   the neutral project. To start over, choose **Open project** and load
   `source/design.json`. Select a screen, choose **Replace screen art**,
   and import your PNG. Repeat for each screen you changed, then choose
   **Save project**.

Use the editor and SVGs offline. You only need a ProtonLink checkout to
export browser assets or build firmware. Keep the canvas size, touch targets,
action names, and hold times unchanged. The exporter rejects changes to
bound controls. `guides/layout-map.json` lists the exact coordinates.

Audio Options is separate. Edit `source/editable-art/audio-options.svg`,
export a 410 × 502 PNG, and use it in place of
`source/artwork/audio-options.png`.

## Test and export

In your checkout, install Playwright 1.51.0 and Pillow 11.2.1, then install
Chromium with `python -m playwright install chromium`. Replace the paths
below with your own:

```sh
python tools/visual-editor/export_pack.py \
  --project path/to/your-design.json \
  --audio-options path/to/audio-options.png \
  --out build/your-theme \
  --browser-out build/your-theme/approved-assets.js \
  --review-zip build/protonlink-visuals-your-theme.zip
```

For the browser, copy the new `approved-assets.js` to `simulator/` in a
test checkout and reload the locally served simulator. To try the neutral
artwork without editing, use the prebuilt files in `swap-in/`. For a native
build, put the generated headers in `firmware/main/generated/` before
rebuilding. The ZIP isn't flashable firmware and doesn't include utility
screens that don't have editable artwork.

Before sharing, check Field Lock, navigation, button states, and the contrast
of live text. Keep the editable JSON and SVGs with the theme. Name the archive
something like `protonlink-visuals-your-theme.zip`, and share only artwork
you made or have permission to redistribute.
