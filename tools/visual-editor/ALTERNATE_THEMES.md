# Original ProtonLink artwork packs

| Pack | What it looks like |
| --- | --- |
| **Transit Dispatch** | A teal municipal console with amber route markings and a transit-map instrument. |
| **Cryogenic Response** | Ice-blue glass, angular brackets, frost cracks, and a six-point instrument. |
| **Containment Forge** | Copper hardware, vented rails, and an eight-spoke containment coil. |

These are new SVG designs, not filters applied to Original Beta 1. They
cover eight watch screens, Audio Options, and the generated Connection
tiles. Button positions, navigation, command states, and equipment behavior
stay the same. The packs don't replace native utility screens or change
GPStar settings.

## Swap in a pack

Open `preview-sheet.png` to see all the screens. If you just want to try the
look, choose it from **Watch artwork** in the browser simulator. For a custom
build, unzip the individual pack or open its folder in the editable bundle:

1. **Browser:** In a ProtonLink checkout, replace
   `simulator/approved-assets.js` with `swap-in/browser/approved-assets.js`.
   Serve your checkout over local HTTP and reload the simulator. Put the
   original file back to revert.
2. **Watch or Mac:** Copy both files in `swap-in/native/` to
   `firmware/main/generated/`, then [build as usual](../../firmware/README.md).
   Running the default artwork exporter after that restores the original
   art. If you build for the watch, follow the regular backup and flash
   instructions. The theme ZIP isn't flashable firmware.

To edit a screen, open its SVG from `source/editable-art/` in a vector
editor and export a 410 × 502 PNG. Use the standalone pack's
`source/visual-editor.html`, or the bundle's top-level `visual-editor.html`.
Open `source/design.json` for the pack and use **Replace screen art**.
Pass the separate Audio Options PNG to `--audio-options` when exporting.
Edit the source, not generated firmware headers. See the [theme kit](README.md)
for naming and export details.

## Rebuild the packs from source

Install the [exporter dependencies](README.md#build-and-review-from-a-checkout)
and run from the ProtonLink root:

```sh
python tools/visual-editor/build_alternate_packs.py --out build/alternate-art
```

Use `--theme transit-dispatch`, `--theme cryogenic-response`, or
`--theme containment-forge` to build just one. A theme build doesn't replace
the CI checks or a review on the physical watch.
