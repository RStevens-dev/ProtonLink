# Three retro ProtonLink artwork packs

| Pack | What it looks like |
| --- | --- |
| **Ghostbusters ’95** | A Windows 95-style field terminal with beveled gray buttons, a pixel-art proton pack, a no-ghost badge, and containment stripes. |
| **Slimed Style** | The original steel-and-green cabinet after a run-in with Slimer: glossy ectoplasm, droplets, and a wet drag mark on Field Lock. |
| **Digital Field '84** | A period digital watch with a charcoal case, red and blue pinstripes, a gray-green segmented display, and a proton-pack LCD icon. |

The desktop chrome and watch markings are decorative. The references
describe the style, not an affiliation. All three packs keep the 410 × 502
layout, equipment commands, touch targets, labels, and hold times.

## Drop a pack into ProtonLink

- **Browser:** To try a built-in theme, choose it from **Watch artwork**.
  For a source checkout, copy the pack's `swap-in/browser/approved-assets.js`
  over `simulator/approved-assets.js` and reload your locally served
  simulator. Restore the original file to switch back.
- **Watch or Mac:** Copy both files from `swap-in/native/` to
  `firmware/main/generated/` before building. Running the default artwork
  exporter again replaces the theme with the original. These headers are
  not flashable firmware.

Each pack includes eight themed screens, Audio Options, and generated
Connection artwork. Native utility screens and GPStar firmware stay as they
are. To make your own version, edit the SVG masters in `source/editable-art/`
and keep Slimed Style's adjacent `base/` folder with its SVGs: the slime art
links to the original beneath it. Open `source/design.json` in the editor
(`source/visual-editor.html` in an individual ZIP, or `visual-editor.html`
at the top of the bundle), then use **Replace screen art**.

Install the [exporter dependencies](README.md#build-and-review-from-a-checkout)
and build from the ProtonLink root:

```sh
python tools/visual-editor/build_requested_styles.py --out build/retro-styles
```

Use `--theme made-in-ms-paint`, `--theme slimed-style`, or
`--theme digital-field-84` to build just one.
