# Make a ProtonLink theme

This creator kit is a neutral starting point for the eight artwork-backed
watch screens plus Audio Options. It changes the look of the controller,
not the connected GPStar equipment.

## Start here

1. Unzip the kit and open `preview-sheet.png`. Keep an untouched copy of
   `source/design.json` so you can restart from the approved layout.
2. In Inkscape or another SVG editor, open a screen under
   `source/editable-art/`. Import the matching file from `guides/` as a
   separate, lockable layer. **Amber** marks fixed touch targets, **blue**
   marks live readings, and **violet** marks interactive readouts such as
   the audio faders. The dashed frame is a rounded-edge reference, not a
   touch target. Some online and offline footprints are intentionally shared.
3. Edit the artwork, then **hide or remove the guide layer**. Export a
   410 × 502 PNG. Keep control labels readable, and don't paint sample
   readings, permanent warnings, or connection states onto the background.
4. Open `tools/visual-editor/index.html` from a ProtonLink checkout in
   Chrome or Edge. Load `source/design.json` with **Open project**. Pick the
   screen, choose **Replace screen art**, and import the PNG. Repeat for the
   screens you changed, then **Save project**. Keep the size, touch geometry,
   action names, and hold times. The exporter rejects changes to bound controls.

The kit points to the checkout's visual editor rather than bundling its
preloaded reference artwork. No repo access is needed to edit the SVGs.
Audio Options uses a separate raster: edit `source/editable-art/audio-options.svg`
and render it to replace `source/artwork/audio-options.png`.

## Test and export

From the checkout, install the exporter requirements (Playwright 1.51.0,
Pillow 11.2.1, and Playwright Chromium). Replace the sample paths, then run:

```sh
python tools/visual-editor/export_pack.py \
  --project path/to/your-design.json \
  --audio-options path/to/audio-options.png \
  --out build/your-theme \
  --browser-out build/your-theme/approved-assets.js \
  --review-zip build/protonlink-visuals-your-theme.zip
```

For the browser, copy the generated `approved-assets.js` into
`simulator/` in a test checkout and reload the locally served simulator.
The kit's `swap-in/` folder contains prebuilt neutral assets if you want
to try the template before editing. Native assets go under
`firmware/main/generated/` before rebuilding; the kit is not flashable
firmware. Utility screens without editable artwork are not part of the kit.

Before sharing, check Field Lock, button states, live text contrast and
navigation in the simulator. Keep the SVG sources and project JSON with your
theme. Use a name such as `protonlink-visuals-your-theme.zip`, and use art
you've made or have permission to redistribute. For exact fixed geometry,
see `guides/layout-map.json`.
