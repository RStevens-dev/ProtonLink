# Original ProtonLink artwork packs

| Pack | Artwork direction |
| --- | --- |
| **Transit Dispatch** | Amber route markings, teal municipal panels, and a transit-map field instrument. |
| **Cryogenic Response** | Ice-blue instrument glass, angular brackets, frost fractures, and a six-point cryogenic sensor. |
| **Containment Forge** | Copper hardware, vented rails, and an eight-spoke containment coil. |

The three packs use new SVG artwork, not color filters over the default design.
Each contains the same eight approved themed screens plus Audio Options and
generated Connection tiles. Position, size, touch targets, navigation, command
state mapping, and equipment behavior are not theme settings. Native utility
screens and GPStar hardware settings are outside these packs.

## Swap in a pack

1. Unzip the chosen pack. Open its `preview-sheet.png` to compare screens.
2. **Browser:** In a ProtonLink checkout, replace
   `simulator/approved-assets.js` with `swap-in/browser/approved-assets.js`.
   Serve the checkout over local HTTP and reload the simulator. Restore the
   original file to revert.
3. **Native watch or Mac:** Copy both files under `swap-in/native/` into
   `firmware/main/generated/`, then [build as usual](../../firmware/README.md).
   Do not rerun the default artwork exporter after copying them; it would
   replace the selected theme. For a new watch image, follow the normal
   backup and flashing instructions. The ZIP is not a flashable release.

To edit artwork, open the SVGs under `source/editable-art/` in a vector editor.
Export any changed screen to 410 × 502 PNG. Open the included visual editor,
load `source/design.json`, and replace the relevant screen art. Use the
separate Audio Options PNG as input to `--audio-options`. Do not edit
generated firmware headers. See `SWAP-IN.txt` and the [theme kit](README.md).

## Rebuild the packs from source

After installing the visual exporter's Python and Chromium dependencies,
run from the checkout root:

```sh
python tools/visual-editor/build_alternate_packs.py --out build/alternate-art
```

Use `--theme transit-dispatch`, `--theme cryogenic-response`, or
`--theme containment-forge` to build a single pack. Compilation for release
requires CI and physical validation separately.
