# ProtonLink visual theme kit

Change how the watch looks without changing how it controls your GPStar
pack. The original industrial Beta 1 design is still the default. You
don't need a watch or a GPStar connection to edit or preview artwork.

## Download the editable kits

| If you want to… | Download |
| --- | --- |
| Make a theme from scratch | **`ProtonLink-Theme-Template.zip`**. The neutral project includes editable SVGs, a 410 × 502 canvas, layout guides, and an offline editor. |
| Remix an existing design | **`ProtonLink-Editable-Theme-Packs.zip`**. All four built-in presets have a project, a manifest, and a preview sheet. Alternates include SVG masters. Original Beta 1 uses editable layers and raster art. |

Look for both ZIPs in [releases that include the theme kits](https://github.com/RStevens-dev/ProtonLink/releases).
For development builds, get the **protonlink-editable-theme-kits** artifact
from a successful [Theme kits run](https://github.com/RStevens-dev/ProtonLink/actions/workflows/theme-kits.yml).
GitHub may ask you to sign in. You can also build both ZIPs from a checkout
after installing the [exporter dependencies](#build-and-review-from-a-checkout):

```sh
python tools/visual-editor/build_editable_theme_packs.py --out build/theme-kits
```

## Build your own watch layout locally

In the full Visual Editor, choose **Check for Watch** before building.
It lists design problems and takes you directly to the affected layer or
screen. You can save an unfinished draft without fixing everything first.
A passing check means the design rules passed, not that the firmware has
been built. The local builder also checks decoded images and final size.

Use **Save workshop bundle** after editing. With the ESP-IDF 5.4
environment active and the [exporter dependencies](#build-and-review-from-a-checkout)
installed, run from this checkout:

```sh
python tools/visual-editor/build_local_workshop.py my-workshop.json --out build/my-watch
```

A Project JSON or ProtonLink review ZIP is also accepted. Use a new or
empty output folder. The command validates before compiling: unsupported
commands, missing destinations, stranded screens, unsafe or overlapping
touch regions, and artwork above the budget stop the build with an
explanation. To validate and generate previews without ESP-IDF, use the
same arguments with `tools/visual-editor/compile_local_workshop.py`.

The local build starts in the native Field Lock, then opens the authored
Pack layout when unlocked. You can replace supported stock pages and add
custom pages with routes, images, labels, independent touch regions,
typed GPStar actions and supported readouts. Each page must be
reachable from Pack and must have a route back to stock More, Settings,
or Connection, directly or through another page. Field Lock and
Connection remain stock. The command's native hold and equipment gates
still apply when you move it to a different button. Gen I/Gen II tags
filter display fields only. Unknown or stale readings do not establish
a rig generation or show generation-specific fields. Pack Temperature
requires GPStar Gen II even when tagged All. When there is no valid
reading, a connected Gen II shows Unavailable rather than a fake zero.

The stock watch, ordinary fixed-slot simulator exports and the legacy
LVGL scaffolding are separate. This compiler rejects edited protected
pages, custom sliders, unsupported fields and unreviewed actions; it
does not make up readings or silently omit those edits. Use the stock
Audio controls, a reviewed volume-step button, or a supported field
where appropriate. The local watch uses its built-in fonts for dynamic
readouts; background art is rendered from the offline editor and stored
in a bounded palette. Keep button labels understandable at 410 × 502.
The local build keeps the stock 4 MiB factory partition if the linked
app fits. Larger artwork uses an explicitly reported 6 MiB local
factory partition. Only its size changes: factory starts at the same
offset and every other partition, including NVS settings, is identical.
Use `--partition stock` to reject designs that don't fit the stock map,
or `--partition expanded` to choose the larger local layout explicitly.
Neither choice writes NVS or requests a mass erase. Back up before
installing or rolling back between layouts anyway; the build cannot
guarantee any particular watch's existing contents.

The [Workshop editor-to-watch CI](../../.github/workflows/workshop-watch.yml)
exports a synthetic design in Chromium, builds it with the same command,
and boots the packaged image in ESP32-S3 emulation. It checks the custom
art, navigation back to the stock menus, a mapped control's hold and
touch bounds, and that holding it offline has no effect. Physical testing
is separate; this does not certify a watch or a connected GPStar pack.

Open `protonlink-layout-preview.json` in the offline **Workshop
rehearsal** to inspect the generated design. In the checkout, start
`python -m http.server --bind 127.0.0.1 8000` and open
`http://127.0.0.1:8000/simulator/workshop.html`; it starts disconnected.
It can simulate display
generations, pack state and holds, not contact equipment. The build
writes `watch/ProtonLink-Watch-ESP32-S3.zip` beside `watch/SHA256SUMS.txt`
for the Waveshare ESP32-S3-Touch-AMOLED-2.06 only. It does not install
anything. Back up the exact watch and keep a known bootable stock image
before choosing to write a custom build.

## Add or remove screens

Use **Add screen** under **Screens**. Give the page a distinct name; the editor
adds a header and navigation back to the built-in pages. Add your own layers
or put a button on another page, then use its **Navigate to screen** setting
to open your page in **Preview**. You don't need Advanced layout tools.

Select a custom page to **Rename screen** or **Remove screen**. Renaming keeps
existing links. Removing a page asks first if it contains layers or other
pages link to it. Removal also clears those links and any actions on those
same buttons so they don't unexpectedly become equipment controls.
**Undo** restores the page, its layers and its links.

Built-in pages cannot be deleted. You can **Hide optional screen** on
**About** or **Presets** and bring it back under **Screens** with **Restore**.
Routes to hidden pages stay in the project and are unavailable in Editor
Preview until restored. Field Lock, Connection and other stock pages stay
available.

**Save project** or **Save workshop bundle** preserves your changes. Adding,
renaming or removing custom screens is reflected in a valid local
Workshop build. Hiding optional stock pages remains an Editor feature;
restore those before building. Neither feature changes an existing stock
installation or the ordinary fixed-layout simulator.

## Resize and test a layout

- **Protected theme geometry** keeps stock controls in place. Turn on
  **Advanced layout tools** to prototype custom geometry. Field Lock and
  Connection stay fixed. Nothing in layout tools can change the gates of
  the selected GPStar command.
- Select a layer on the canvas or in **Layers**. Drag its body or one of its
  eight handles. Hold **Shift** while resizing for a fixed ratio, or turn
  on **Keep aspect ratio**. Arrow keys nudge one pixel, **Shift** + arrow
  moves ten, and handles accept arrow keys when focused. Use **Alt** during
  a drag to skip alignment guides and grid snapping.
- **Shift** + click adds or removes items from a selection. Use
  **Alt** + **Shift** + click to cycle through stacked layers. Selected
  layers share a bounding box and resize together. Open **Geometry** to
  enter X/Y/Width/Height or align those layers.
- The dashed inset marks the rounded **safe area**. Move foreground art and
  controls inside it. For decoration that should extend to the frame,
  turn on **Allow decorative bleed** on an image, panel, or hazard stripe.
  Buttons cannot use decorative bleed.
- **Touch bounds** overlays where presses count. A custom button can use
  a separate touch rectangle; moving or resizing the visual layer carries
  the rectangle with it. Preview respects the rectangle, the assigned
  action's hold, and its equipment gates. A custom target must be at least
  44 × 44 pixels, overlap its own art, stay in the safe area, and not
  overlap another target. Invalid targets are blocked in Preview. Warnings
  flag clipped labels or conflicting geometry without moving other layers.
- **Fit** and **Zoom** change how the design appears on your monitor. At
  **100% / watch pixels**, one layout pixel uses one CSS pixel. Physical
  size still varies by display. Use **Preview state** and **Touch bounds**
  to inspect the layout before sharing it.
- A drag is one Undo step. **Escape** cancels it, and **Reset original
  geometry** restores the selected bounds without resetting text, color,
  art, or commands.
- The editor autosaves the latest settled draft locally when the browser
  permits it. Use **Recover autosave** to inspect and recover that copy, or
  **Download backup** to save an independent copy. **Open project** shows
  what a file contains before switching; the previous draft stays in the
  artwork list until you close the tab.

**Review layout export** distinguishes the fixed stock exports from a
custom local Workshop build. Projects and Workshops keep all layers and
bounds. For custom touch boxes or layouts, use the local build or
Workshop rehearsal instead of the ordinary fixed-slot simulator profile
or stock asset exporter. The legacy LVGL header is visual scaffolding only:
it does not include custom touch regions, action callbacks or gates.

## Show a field on one generation

Select a display label, panel, or telemetry readout. In **Display field
visibility**, choose **All rigs**, **GPStar Gen I only**, or **GPStar Gen II
only**. All rigs is the default, including on older projects. Edit mode
always shows every layer.

Enter **Preview** and choose **Preview rig** to compare generations. An
unknown rig shows only **All rigs** fields. Hidden fields don't move any
other layer. On a background with information baked into the artwork, the
preview covers that readout's area so hidden information does not show
through.

These tags affect what the Editor shows, not which commands equipment
supports. Buttons, navigation, sliders, and Field Lock can't be tagged.
**Save project** and **Save workshop bundle** keep the tags. The local
Workshop build and Workshop rehearsal apply them. They aren't applied by
the ordinary fixed-slot simulator, stock asset exporter or legacy LVGL
export. **Review layout export** lists tagged fields.

## Switch built-in artwork

Unzip **ProtonLink Visual Editor**, keep the JavaScript files next to
`visual-editor.html`, and open the HTML file. **Theme gallery** shows
a preview of Original Beta 1 and the three retro looks before you switch.
**Artwork preset** is the compact list view. The blank Creator Template is a separate download, not a preset. Drafts
stay separate while the tab is open. Choose **Save project** before closing
the tab. When you save a built-in preset, its Audio Options art carries over
unless you override it with `--audio-options` at export.

Use **Watch artwork** in the browser simulator to try a design without
changing the screen, Field Lock, or equipment status. The browser remembers
your choice. On the physical watch, changing the artwork requires a rebuild.

## Edit without building

1. Unzip the whole kit and open the editor in Chrome or Edge. In the
   template and the full collection, it is `visual-editor.html` at the
   top level. In an individual review ZIP, it is
   `source/visual-editor.html`. In a checkout, open
   `tools/visual-editor/index.html`.
2. Choose **Open project**. In the collection, open
   `packs/<theme-id>/source/design.json`; in an individual ZIP or the
   template, open `source/design.json`. The template also opens directly
   into the neutral project. In a checkout, use
   `tools/visual-editor/design.json`. Save a working copy rather than
   editing generated files.
3. Select Pack, Field Lock, Audio, Music, More, Stream, Sensors, or Power.
   Select a layer to change its colors. **Replace color** swaps an exact
   hex color in layer backgrounds, text, and borders, but doesn't recolor
   an image. To change an image, choose **Replace screen art** and import a
   410 × 502 PNG, JPEG, or WebP under 2 MB. The editor embeds it in the
   project. Use **Undo** if you don't like the result.
4. Preview the screen and choose **Save project** to download the JSON.
   Leave the touch targets, navigation, live readouts, and hold times
   unchanged. Keep warnings legible and leave space for live text. Other
   editor pages are prototypes, not the source for native utility screens.
5. Compare the screens in `preview-sheet.png` and check the file names in
   `manifest.json`. Files under a pack's `assets/` are rendered exports;
   edit the source files instead.

For custom Audio Options artwork, edit the separate source where provided
and export a 410 × 502 image; keep the labels aligned with the buttons.
Connection tiles come from the supporting artwork and aren't separate
editor screens. The layered branding SVG is separate from the theme kits
and isn't included here.

## Customize one button

Select a button in **Layers** and choose **Upload button image**. Use a PNG,
JPEG, WebP, or GIF under 2 MB. The editor fits the image inside the existing
button, keeps its transparency, and leaves the touch area unchanged.
Use **Button image fit** to show the entire picture or fill the shape
with a centered crop. Animated images become still images.
**Restore original button artwork** removes just the picture.
**Restore this button to original** resets both the picture and action;
**Undo** can recover the change. **Save project** keeps your picture and
fit choice with your editable JSON.

Use **GPStar action (editor preview)** to try a different Pack, Music, or
Stream action on a prop button. Navigation and Field Lock still work as
before. Switch to **Preview** and press or hold the button to see which
action it would send. The preview never contacts your pack. To try your buttons on the simulator's virtual pack:

1. In the editor choose **Export simulator buttons** to save
   `protonlink-buttons.json`.
2. In the [browser simulator](https://rstevens-dev.github.io/ProtonLink/),
   choose **Load simulator buttons** above the watch and open that file.
3. The watch returns to **Field Lock**. Hold to unlock, then try your
   buttons. Pack, Music, Stream, and Audio volume slots keep their
   original hit areas. The assigned action determines whether you tap
   or hold.
4. Select **Clear button profile** to restore the stock buttons, or
   reload the simulator. Live connection is blocked while the profile
   is active.

Choose **Save workshop bundle** when you want one file instead of a
separate editable project and button profile. **Open project** restores
the editable source. The simulator's **Load simulator buttons** and
the native exporter's `--button-profile` read the same bundle's button
assignments and pictures; they do not execute the editable source.
Existing project JSON and standalone button profiles still work.

On the Music page, **Layers** includes dedicated Stop, Mute, Repeat,
and Shuffle slot buttons. They use the exact coordinates of the
existing watch layout. Use **Search GPStar actions** in the inspector to
find a reviewed command by name, group, or action ID. **Search layers**
filters the list by artwork name, slot, action, or display field without
hiding anything on the watch. Press Escape to clear it, or switch screens
for an unfiltered list on the new screen.

**Keep recovery copy** saves a recovery snapshot in your current browser.
**Resume recovery copy** reopens it after a reload; it warns before
replacing the current working view. Use **Save workshop bundle** for a
file you can back up or move to another browser.

The simulator import never changes a physical watch. For the watch, compile
an explicit profile as described below. A button profile is not firmware.

Use **Customized buttons only** to isolate buttons with a new action or
artwork. It works with Layers search and never hides the watch preview.
**Download button PNG**, under the image controls, recovers the stored
transparent PNG under a stable slot name such as
`protonlink-music-next.png`. It downloads the stored image, not a screenshot
or the cropped preview. Undo keeps the latest change reversible. If you replace
many large pictures, the editor drops older artwork edits rather than
letting memory grow without a limit. Save a workshop bundle for a copy
you can reopen later.

Assign a command and **Automatic command gates** lists what it needs. The
hold, connection, and equipment rules follow the command, not the original
button. In **Preview**, choose **Preview state** to test cases like Pack on,
Wand on, and Command not advertised. **Ready** shows each action under its
own eligible sample conditions. These are simulated samples; the watch
checks real status and capabilities. In the offline simulator, hover a
disabled mapped button for the reason.

**Set pack era** supports 1984, 1989, 2021, and 2024 on equipment that
advertises the corresponding command. The pack and wand must both be off
and idle. Pack era does not change the watch artwork. Start needs the
pack off; Stop and Vent need it on. Stream changes also need the pack on
and a compatible state. Pack power, Vent and stream changes require a
one-second hold, even when mapped to an ordinary tap button.

## Share editable source and proof in one ZIP

1. Change at least one fixed equipment button’s action or image, then
   choose **Save workshop bundle** to get a Workshop JSON.
2. From a checkout with the Visual Editor dependencies installed, run
   the following command. Pick a new output filename.

   ```sh
   python tools/visual-editor/build_workshop_share.py \
     --workshop protonlink-workshop.json --out protonlink-review.zip
   ```

The ZIP contains the unchanged editable Workshop JSON, a small manifest,
and a PNG of five actual Chromium editor rehearsals. It contains no
firmware or live telemetry. Share that one file; users can still unzip
it with normal archive tools to view the PNG on its own.

Open the same ZIP directly with **Open project** in the Editor or
**Load simulator buttons** in the Simulator. For a custom Native build,
use `python tools/visual-editor/export_pack.py --button-profile protonlink-review.zip`
instead of picking separate art and button files. That build uses the
embedded project, so do not supply a second `--project`. The review
builder checks fixed layout geometry; prototype layouts with moved
bound controls are not watch-build shares. JSON is still accepted.

ZIP import accepts only the bounded format generated by this command.
Do not modify or re-compress its entries to add unrelated files; rebuild
from the edited Workshop JSON when you need a new proof.

## Review before export

Choose **Review buttons** for each changed slot's assigned action, tap or
hold requirement, and stock or custom art. Select a row to jump right to
that control, even on a different watch screen. The report warns if an
edit has no fixed slot or a new action still uses stock artwork. The action
picker keeps keyboard focus and your search when you change the assignment.

In the Editor Preview, Tab to a control and use Space or Enter. Keep
the key held on actions that require a hold; releasing early, pressing
Escape, or leaving the control cancels it. In the offline Simulator you
can also hold a key to release Field Lock and operate remapped buttons.
The keyboard path does not enable live equipment commands.

Use **Preview → Preview state** to compare ready, Field Lock, link lost,
request pending, or a long sample status. Assigned action captions appear
over the art in preview so the stock lettering does not mislead. This
is a rehearsal and does not connect to gear or change watch geometry.

The 410 × 502 canvas fits a narrow window automatically. Use **Actual size**
to inspect individual pixels; **Fit canvas** restores the scaled view.
Dragging in a scaled view still uses the real canvas coordinates. Fixed
watch layers stay locked during ordinary theme editing. **Advanced layout
tools** exposes the original layout tools for prototype work; a native
export still requires the approved geometry. Use the standalone simulator
to rehearse the full profile after export. For a printable Pack proof,
run the exporter with `--button-profile` and `--review-zip`; the review
ZIP includes `proofs/pack-control-states.png` captured from these examples.

## Build a native button profile

The same JSON can customize the fixed Pack, Music transport, Stream and
Audio volume button slots in a personal watch or native desktop build.
Use any action in the reviewed GPStar picker, including 1984, 1989, 2021
and 2024 pack sound themes, mute, repeat,
and shuffle when your pack advertises them, or one bounded step up/down
on a known master, effects, or music volume. Audio sliders, navigation,
and Field Lock stay unchanged.

After installing the exporter dependencies, run this from your checkout:

```sh
python tools/visual-editor/export_pack.py \
  --button-profile path/to/protonlink-buttons.json \
  --out firmware/main/generated
```

Build with the normal [watch instructions](../../firmware/README.md#build--flash).
Do not regenerate artwork a second time without the profile. Generate
again without `--button-profile` and rebuild to restore stock actions.
The profile keeps the original watch layout and Field Lock. The assigned action
determines whether you tap or hold and still requires fresh status
and a supported rig state. A caption identifies the assigned action
even if you keep stock art. Use the browser simulator's profile import
rather than `--browser-out` with this option.

The watch's flash layout is unchanged. Pack pictures replace existing
artwork blocks. Additional native button art has a 96 KiB budget.
Small profiles retain RGB565 color; larger profiles use compact
256- or 16-color palettes only as needed. The export reports any
palette reduction, and `native-profile-manifest.json` lists the format
and size of each added artwork block. The packaged review stores the
actual compacted pictures for visual inspection. The profile budget
does not replace checking the final firmware size against the partition.

Maintainers can use `firmware/tests/fixtures/native-button-profile.json` as
the profile, compile the [native desktop simulator](../../firmware/README.md#native-macos-simulator),
then run its executable with `--smoke-profile`. This drives the rendered
Music, Stream, and Audio buttons against the mock pack. Re-export stock art
before running the default `--smoke` test.

## Build and review from a checkout

Install the exporter's dependencies once:

```sh
python -m pip install playwright==1.51.0 Pillow==11.2.1
python -m playwright install chromium
```

From the repository root, substitute your own project path:

```sh
python tools/visual-editor/export_pack.py \
  --project path/to/protonlink-design.json \
  --out build/my-theme \
  --browser-out build/my-theme/approved-assets.js \
  --review-zip build/protonlink-visuals-my-theme.zip
```

Omit `--project` to use the checkout's default. If you edited the separate
Audio Options image, pass its path with `--audio-options` to use that
410 × 502 image. To make a full custom build in your own checkout, use
`--out firmware/main/generated` and
`--browser-out simulator/approved-assets.js`. Updating the physical watch
then requires a rebuild and flash. The art ZIP isn't firmware.

Check screenshots in the simulator and on the watch before sharing a new
theme. Previewing the art doesn't tell you how readable it is on the
physical screen or whether it is easy to operate by touch.

## Asset names

- Give screens lowercase IDs with hyphens: `field-lock`, `audio-options`.
- Start layer IDs with the screen name, as in `pack-start-button`.
- The manifest uses the control ID `pack.start-button`; the action is
  still `start`.
- Append `-normal`, `-pressed`, or `-disabled` to PNG command states,
  as in `pack-start-button-pressed.png`. The app draws the holding and
  pending states over the artwork.
- Name a handoff ZIP `protonlink-visuals-<version-or-theme>.zip`. Rename
  your working source file and ZIP as needed, not action IDs or runtime
  asset keys.

## Original alternate artwork

The [three retro packs](https://github.com/RStevens-dev/ProtonLink/blob/dev/tools/visual-editor/REQUESTED_STYLES.md)
are Ghostbusters ’95 (MS Paint style), Slimed Style, and Digital Field ’84.
The [previous alternates](https://github.com/RStevens-dev/ProtonLink/blob/dev/tools/visual-editor/ALTERNATE_THEMES.md)
are no longer part of the built-in catalog or editable pack collection.
Use the [creator template guide](https://github.com/RStevens-dev/ProtonLink/blob/dev/tools/visual-editor/CREATOR_TEMPLATE.md)
to start from neutral artwork. Build the neutral ZIP on its own with:

```sh
python tools/visual-editor/build_creator_template.py --out build/theme-template
```

After changing a built-in theme, rebuild the catalog and commit the
generated `simulator/theme-<id>.js` files. To refresh the README comparison
images or make a local copy of the offline editor, use the corresponding
command below:

```sh
python tools/visual-editor/build_theme_catalog.py --work build/theme-catalog
python tools/visual-editor/build_theme_proof_sheets.py
python tools/visual-editor/build_editor_release.py --out build/ProtonLink-Visual-Editor.zip
```

The proof sheets show Pack artwork and normal-state buttons. They don't
show live telemetry.
