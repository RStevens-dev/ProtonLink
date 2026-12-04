# Three retro ProtonLink artwork packs

| Pack | Artwork |
| --- | --- |
| **Ghostbusters ’95** (MS Paint style) | A Ghostbusters field terminal drawn in Windows 95 pixels: beveled gray controls, a pixel-art proton pack, no-ghost badge and containment stripes. |
| **Slimed Style** | The original steel-and-green cabinet with glossy ectoplasm drips, droplets and a wet drag mark on Field Lock. |
| **Digital Field '84** | A period digital-watch treatment: charcoal resin, red and blue pinstripes and a gray-green segmented Field Lock display with a proton-pack LCD icon. |

The designs replace only the artwork. The approved 410 × 502 geometry and all
equipment commands, touch targets, labels and hold durations remain in place.
The nonfunctional desktop chrome and watch-style markings are decorative.
The Windows and digital-watch references describe the look, not affiliation.

## Drop a pack into ProtonLink

- **Browser:** Replace `simulator/approved-assets.js` with
  `swap-in/browser/approved-assets.js` from the ZIP, then reload the locally
  served simulator. Restore your original asset module to switch back.
- **Native watch or Mac:** Copy the two files in `swap-in/native/` to
  `firmware/main/generated/` before building. Do not run the default artwork
  exporter after copying them, or it will restore the original artwork.
  These asset headers are not flashable firmware.

For design edits, open `source/visual-editor.html`, then load `source/design.json`.
The editable vector masters are under `source/editable-art/`. For Slimed Style,
keep the adjacent `base/` folder with the SVGs so the original artwork remains
linked underneath the ectoplasm. Each pack contains all eight themed screens,
Audio Options, and derived Connection assets. Native utility screens and GPStar
firmware are unchanged.

With the [usual exporter prerequisites](README.md), rebuild from the checkout:

```sh
python tools/visual-editor/build_requested_styles.py --out build/retro-styles
```

Use `--theme made-in-ms-paint`, `--theme slimed-style`, or
`--theme digital-field-84` to build only one.
