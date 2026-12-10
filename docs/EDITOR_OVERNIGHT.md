# Editor overnight iteration log

Only the temporary `editor-overnight` branch receives these checkpoints.
No live equipment, physical watch, release, or other branch is involved.
The work window closes December 5, 2026 at 13:00 UTC.

## 1. Native parity for existing fixed buttons

Baseline: dev `52970a1`. Candidates: expand native bindings beyond Pack;
carry uploaded art to the same native slots; surface the separate Music
Stop slot in the editor. Completed the first two. Native uses the same
fixed Pack, Music transport, Stream and Audio volume roles as the
browser simulator, with the action's hold and existing native guards.
Music Stop is accepted natively and by the simulator but still needs an
obvious editor control. Navigation, sliders and Field Lock are not reassigned.

Checks: strict C guard harness, three exporter regressions (including
custom artwork pixels and unchanged native geometry), four theme kit
tests, all 130 Node tests, and three Chromium editor/simulator checks.
Real compiled native desktop passed both the unchanged stock `--smoke`
suite and the non-default `--smoke-profile` pointer suite covering Music,
Stream, Audio and offline disarm. This did not execute an ESP32 image.

Local setup: the cloud executor reconnected once before editing; no source
changes were lost. Narrowed an initially ambiguous source-edit match to the
intended artwork button helper before testing. No test failures remained.

Next: put editable source and portable buttons into one validated file;
provide the separate Music Stop slot; make hold/disabled outcomes visible
before export.

## 2. One portable workshop bundle

Candidates: one checked file carrying editable source and runnable buttons;
expose Music Stop without moving the existing watch layout; preview locked,
offline and busy states. Completed the first two.

The editor now saves a workshop bundle the editor can reopen, the browser
simulator can exercise, and the native exporter can compile. The browser
and native exporter read only the typed button payload, not executable
instructions from editable project source. The editor rejects a mismatch
between the bundle's button payload and its editable source. Legacy project
and standalone button files are still accepted. The separate fixed Music
Stop slot is available in the Music layer list.

Checks: 131 Node tests; three native export tests (one compiles the bundle
into fixed artwork and bindings); three actual Chromium tests (including
export, editor reopen, tamper rejection, simulator import and zero bridge
requests); and actual stock and custom native LVGL pointer suites.
Removed a trailing blank line that failed the initial diff-format check;
retested before marking green.

Next: preview ready, locked, offline and busy scenarios and long labels;
show a validation report with trigger, art and incompatible-slot warnings;
generate a portable proof sheet or preview image.

## 3. Rehearse and review before export

Candidates: ready, Field Lock, link lost, busy and long text previews;
a pre-export action/art/hold report; a portable preview proof sheet.
Completed the first two.

Editor preview now renders blocked equipment actions distinctly and prevents
the rehearsal from reporting a dispatch in those states. Fixed layout and
local navigation are unchanged. Button Review shows changed fixed slots,
assigned triggers, original or custom art, and warns about stock art or
unmapped edits. It never contacts live equipment.

Checks: 131 Node tests, three native exporter tests, both actual native
desktop pointer variants, and four Chromium tests including blocked attempts,
a guarded successful rehearsal, long status and watch-relative geometry.
The first geometry assertion compared page coordinates and failed after
the dialog scrolled. The corrected watch-local rectangle assertion passes.

Next: export a printable state sheet with real editor pixels; add an
explicit recoverable copy for anyone interrupted mid-edit; make preview
controls easier to reach when the editor scrolls.

## 4. Portable proof sheet and recoverable drafts

Candidates: printable proof of the five rehearsal states; recover an
interrupted draft; make preview controls easier to reach on smaller
windows. Completed the first two.

A native review ZIP compiled with a button profile now includes the actual
Pack rehearsal pixels from Chromium, five visibly different states in a
named printable image. This is editor evidence, not five live equipment
screens. The offline editor can also keep a local recovery copy and
reopen it on the same browser. It warns before replacing a saved copy or
the active view, and portable download still works if storage is blocked.

Checks: 131 Node tests, three native exporter tests (including all five
distinct captured frames in the ZIP and its manifest), both real native
pointer variants, and five Chromium tests. The first recovery test
exposed that reopening prompted to start on the first screen. Recovery
now retains the screen where the copy was made; reload, safe overwrite
cancel, and storage-denied fallback pass in Chromium.

Next: fit the working face on a narrow window, keep control geometry
protected by default, and improve access to layers and preview controls.

## 5. Make previews honest and usable on a small screen

Candidates surfaced by the actual proof: assigned labels covering stock
lettering; a no-link status that does not still show connected Wi-Fi; fit
the canvas on narrower displays without changing its coordinates.
Completed all three. Preview labels are deliberately excluded from baked
native artwork because native supplies its own action caption. The proof
sheet still captures the review labels as seen in the editor.

Checks: 131 Node tests, three native exporter checks (including untouched
custom picture pixels), six Chromium tests (including a scaled drag
that moves exactly 20 logical pixels), and both stock and custom real
native desktop pointer suites. All passed on the first final run.

Next: bring native Pack captions in line with the preview when using
stock art; add more reviewed music options to the shared action picker;
protect fixed controls from accidental layout editing.

## 6. Clear native captions and more reviewed music actions

Candidates: center assigned captions over stock Pack lettering; add the
already-guarded mute, repeat and shuffle options; protect fixed geometry
during ordinary theme editing. Completed the first two. Native keeps the
caption near the lower edge when supplied artwork should remain visible.
The three new choices use the canonical option queue and require known
settings and advertised support; they do not accept raw routes.

Checks: native C harness including blocked missing capability and
unknown option state; 131 Node tests; native renderer checks; six
Chromium tests including real simulated Shuffle reassignment; both
actual desktop pointer suites including centered stock-art caption and a
Shuffle tap on a former volume key without moving that volume. All passed.

Next: guard fixed layers in normal retheming; add more reviewed bounded
audio level choices; improve search within long layer and action lists.

## 7. Protect fixed geometry and allow bounded audio actions

Candidates: keep fixed layers protected during ordinary artwork editing;
map a single bounded audio step; speed up searching for controls.
Completed the first two. Standard workshop mode prevents moving, resizing,
deleting or accidentally exposing raw bindings on fixed watch layers.
Advanced layout tools remain for prototype work, not native geometry
changes. Six new actions take one master, effects or music step using
the existing direction-specific native command or simulator volume queue.

Checks: native C guards for unknown/boundary values and correct channel;
131 Node tests; three native exporter tests; seven real Chromium tests
including attempts to drag, nudge and delete a fixed layer while changing
its reviewed action, plus a real simulated volume step; stock and custom
native executable pointer suites including a remapped Music volume step.
All passed.

Next: add search to the growing reviewed action picker, expose the
three fixed Music option buttons as target slots, and add layer search.

## 8. Find reviewed actions and use every fixed Music option slot

Candidates: action search, repurpose the actual Mute/Repeat/Shuffle
buttons in Music, and layer search. Completed the first two. Action search
matches a reviewed action's name, ID or group. The fixed Music options
appear in the editor at their real native rectangles. Unmodified controls
retain normal behavior, and replacing them does not send their old option.

Checks: 131 Node, three native exporter checks, seven Chromium tests
(including a searched action in the fixed Mute position and actual browser
track advance without default Mute), and both actual stock/custom native
pointer suites (including reassigned Shuffle changes effects volume only).
All passed.

Next: search layers by visible label and binding; run the full one-file
workflow from the actual offline editor ZIP instead of source alone;
consider the remaining local Audio Options preset targets separately.

## 9. Find layers and verify the actual download

Candidates: searchable current-screen layers; a complete offline editor
ZIP smoke path; coverage for the optional local Audio Options presets.
Completed the first two. Layer search matches visible names, stable
slot IDs, actions and bindings without hiding anything on the watch.
Selection is retained and Escape clears the search.

Checks: 131 Node tests; three native exporter tests; both actual native
pointer variants; nine Chromium cases. The new package test builds and
opens the real offline editor ZIP, picks Slimed Style, finds a fixed
layer, assigns a reviewed action, saves and reopens the same workshop
file, and observes zero HTTP requests. All passed.

Next: add a visual preset gallery from the actual bundled art; exercise
the standalone blank Creator Template ZIP; reset the layer search when
navigating to a different screen.

## 10. Make it visual and verify both real offline packages

Candidates: actual bundled preset thumbnails; exercise the standalone
blank Creator Template ZIP; clear obsolete layer filters on screen changes.
Completed all three. The visual gallery previews the real four bundled
designs without network access; the blank template stays separate and
opens into neutral art. Navigation resets old layer filters.

Checks: 131 Node, three exporter, ten real Chromium tests, the existing
browser/installer suite (passed result file), and both actual stock and
custom native desktop pointer builds. The neutral archive test opens its
real offline editor, retains neutral art and fixed geometry, saves a
working remap, and connects to no outside service.

Inspection found a storage risk for the *largest possible custom profile*:
the 4 MiB ESP32 application partition has only limited space beyond the
existing stock build, and uncompressed extra images can exceed it.
This has not been attempted on a physical watch. Next: cap extra
compiled image bytes without changing the partition; preserve the best
quality within the cap and clearly report downsampling; run a maximum-art
profile render to verify all target slots still work.

## 11. Fit maximum artwork without changing the flash layout

Candidates: enforce a native image budget; keep maximum color until it
needs reducing and report the resulting formats; build a true maximum-art
profile. Completed all three. Additional artwork gets a 96 KiB budget.
The exporter picks compact palettes deterministically as needed and
reports the actual byte count, format, and picture file for each slot.
Pack images still replace existing fixed-size blocks. No partition change.

Checks: 131 Node, five native exporter tests (exact I4 nibble/palette
ordering at odd row widths, all slots authored, declared bytes recalculated
from the actual raster sizes), ten real Chromium tests, and both stock
and maximum-art compiled native desktop pointer builds. All 21 additional
positions contained artwork in the maximum build: 95,499 extra bytes.
The first maximum-art test assumed underscores remained in exported
filenames. The manifest now reports the exact file names, and reruns pass.
These are not yet linked ESP32 binary sizes.

Next: add fit/crop for uploaded artwork, make a whole-button reset
reversible, and if official tools are available link an exact maximum-art
ESP32-S3 image and boot it only in emulation.

## 12. Fit button art and undo a whole-button reset

Reviewed the constrained artwork workflow: portrait artwork still had only
letterbox fit, clearing an image and clearing its assignment took separate
steps, and the full flash-margin claim needed an ESP32 link. Added centered
Fit and Fill/Crop without changing the hit area, and one Undo-able action to
restore a control's artwork and action while retaining its original slot.
Both Editor and offline Simulator preserve the fit in one Workshop bundle;
the native exporter applies the equivalent fixed-size crop. Older profiles
keep Fit. A fit value needs an embedded image and rejects unknown modes.

Checks: 131 Node cases, five native exporter cases (including a real portrait
image whose Native center crop reaches both edges), ten real Chromium cases
(project round trip, identical hit bounds, reset then Undo, and Simulator crop),
and compiled default/custom native desktop pointer smoke. The pinned ESP-IDF
SDK is preparing an exact maximum-art link in a detached workspace; no
physical device was contacted.

Next: keep keyboard focus during common Inspector edits; make Button Review
jump to a listed control; and consider an optional view of only changed
button layers as the alternative third improvement.

## 13. Keep your place while reviewing and editing

From the previous version, the three small problems were losing keyboard
focus and the search text after assigning an action, having to find a
listed control manually after reviewing it, and not being able to isolate
changed layers. The first two are fixed: selecting an action keeps focus
and the filter; selecting a row in Button Review opens that exact control,
on its own screen, with keyboard focus on the action picker. Review uses
the same validated slot index that builds the portable profile.

Checks: 131 Node, five exporter, ten real Chromium cases (Pack across
screens, fixed Music Stop, retained focus and query), and both compiled
desktop watch smoke paths. An initial test-edit script matched a test line
twice; corrected the test patch and reran the complete suite.

Also linked the exact maximum-art firmware at `da138600db4c` with official
ESP-IDF v5.4.3. The unsigned ESP32-S3 app was 4,130,208 of 4,194,304 bytes
(64,096 bytes free, unchanged partition). Binary SHA-256:
`cc503bca13bf66d226aa9442c7b1199618c85e00928e4b7a7f64cc1f4199692b`.
Using Espressif esp-emu 1.4.0 with mocked FT6146 touch, unlocked the
local Field Lock and captured the 410×502 Music screen showing all custom
Music art and the offline Link Lost state. Physical hardware, connection
credentials, and PMIC/battery were not part of this run.

Next: isolate changed layers, let creators recover a normalized button PNG
with a stable name, and consider a batch inventory export as the third
alternative.

## 14. Find modified controls and recover their PNGs

The review identified three opportunities: isolate customized controls,
make uploaded images individually reusable, and offer a separate batch
inventory export. Implemented the first two. The Layers view can show only
buttons with custom art or actions, alongside the current search; the
watch itself stays intact. The Inspector downloads the saved transparent
PNG using a name derived from the original slot (for example,
`protonlink-music-next.png`). Choosing Fill does not destructively crop it.

Checks: 131 Node, five exporter, ten real Chromium cases, and both native
desktop pointer variants. The first browser run flagged a scroll-sensitive
comparison after clicking Download: the document moved but the button did
not. The assertion now measures logical watch coordinates at every step.
The expanded exact ESP emulation of `da138600db4c` also showed custom
Pack and Audio screens and yielded byte-identical Music frames before and
after an offline long hold on a mapped Start button.

Next, based on those actual 410×502 framebuffer captures: shorten long
labels on narrow native buttons, cover misleading original action text
under remapped Pack labels, and consider making the interactive ESP
capture procedure independently reproducible from the repository.

## 15. Read reassigned actions on the native watch

The exact emulated frames showed three follow-up opportunities: stop
mid-word wrapping in narrow Audio keys, hide misleading stock lettering
under remapped Pack captions, and turn the local ESP capture script into
a maintained contributor tool. Implemented the two presentation fixes.
Only keys narrower than 60 px use short, explicitly broken captions;
larger controls keep complete action names. When an action replaces
stock Pack lettering, its centered opaque caption plate is taller,
without covering the lamp or changing the original touch target.

The first desktop check caught an overly broad compact threshold on the
65 px Music Stop key. Narrowed the policy to the target controls, updated
the desktop Audio smoke to require the new captions, and repeated both
custom and default pointer suites. Also passed the native C catalog and
guard harness, 131 Node, five exporter, and ten real Chromium cases.
The refined maximum-art ESP32-S3 test build was 4,130,576 bytes, 63,728
below the unchanged 4 MiB partition. No real pack or watch was used.

Next: map GPStar's four reviewed equipment sound eras without confusing
them with watch artwork, expose safe disabled-control reasons in the
offline simulator, and consider the reusable capture harness next.

## 16. Add reviewed pack sound eras and explain unavailable controls

Compared the restored native labels with the reviewed action picker.
There were three useful gaps: existing GPStar movie-era sounds were not
assignable, an unavailable simulated mapping gave no reason, and the
native proof procedure still lived in scratch. Added four typed actions
for 1984, 1989, 2021, and 2024 pack sounds. They are deliberately separate
from watch artwork. They use existing idle-pack-and-wand, telemetry, and
capability checks, and the simulator explains why a mapped key is disabled
without enabling live transport.

Checks include native C route/idle/known-capability cases and real pointer
tests (specific year changes while preserving the original Music transport
state, alternate year disabled once powered). Initial browser checks
correctly rejected the default unsupported Gen 1 scenario; the final case
keeps that assertion, opens the real Developer Tools controls, switches to
the supported mock profile, then verifies selected and powered blockers. The final matrix
passed 131 Node, five exporter, ten editor/simulator Chromium, and 25
existing browser/installer tests plus both native desktop smoke paths.

Next: turn the proven ESP capture into a reusable local one-command proof,
publish a deterministic synthetic profile for the full extra-art budget,
and consider a separate stock-versus-custom screenshot comparison report.

## 17. Reproduce a max-art native watch proof

The native release checks could be repeated more reliably with a real
offline ESP runner, a deterministic full-art fixture, or a separate
comparison report. Implemented the runner and the fixture. The runner
verifies the blank credentials and expected flash layout, boots the
existing ESP32-S3 app on loopback co-simulation with a mocked touch
controller, and emits a proof JSON with exact app and panel checksums.
No USB, live bridge, package release, or hardware is used.

Checks: 131 Node, eight exporter/proof unit cases (including out-of-build
flash paths, credentials, and a mismatched frame), ten real Chromium
cases, and actual stock/max-art desktop pointer smoke. Fixed escaped
fixture literals after the first test import failed. The first real
proof invoked SDK Python without Pillow; the documented host Python
rerun passed. For exact app commit `abe111151ef0`, official ESP-IDF
5.4.3 and esp-emu 1.4.0 linked a 4,130,736-byte app with 63,568 bytes
remaining and 95,499 bytes of additional art. App SHA-256:
`39eff2df678132f698d652ba9fee23b29919696e7ab3ebed9fb5e2516321a617`.
All five panel checks passed; Music before/after the offline hold matches
exactly. Settings on a physical watch and live control remain unverified.

Next: harden both the editor and offline simulator against corrupt images,
prevent a slow import from replacing the latest edit or load, and run one
release-style Native CI job on the temporary branch only.

## 18. Make offline imports all-or-nothing

A PNG with a valid signature but no decoded pixels could pass the browser
profile check, and async decoding added a second concern: a slow open
might overwrite a newer draft. The Editor and Simulator now validate the
actual bounded image before replacing anything. Duplicate embedded PNGs
are decoded only once and released. A malformed file leaves controls and
the offline rehearsal as they were. An older Editor open cannot replace a
newer file or a draft edited while decoding.

Checks: 132 Node, eight native exporter/proof tests (including a truncated
PNG), twelve real Chromium cases, and stock/custom native pointer smoke.
Real Chromium confirms corrupt art preserves the current Editor and
unlocked Simulator profiles without reaching the bridge; a deliberately
deferred decode preserves both a later button edit and a later import.
The nonpublishing Native Watch workflow temporarily accepts this branch
for one release-style check; its result will be recorded separately before
removing the trigger.

Next QA after the CI checkpoint: verify all fixed slots against generated
cross-platform bounds; exercise mobile and keyboard paths in the packaged
editor; profile repeated artwork edits as a third candidate.

The one-run [Native Watch check #201](https://github.com/RStevens-dev/ProtonLink/actions/runs/47482035792)
passed on exact commit `9dcb27211a22` (artwork tests and ESP32-S3 build).
It produced the normal editor and stock-watch build artifacts; the
dev-only bench package job was skipped as intended. The temporary branch
trigger was then restored to the original main/dev-only configuration.
No release, main, or dev updates were made.

## 19. Check action parity, real phone-sized input, and fixed geometry

The strongest follow-up QA was to verify every fixed slot across the
three surfaces, exercise the packaged editor with both touch and keyboard
on a small screen, or profile repeated edits. Implemented the first two
in this test-only cycle. The contract asserts agreement for all 28 action
IDs and all 24 fixed rectangles and their assigned tap/hold behavior,
using the actual generated Native manifest and real Chromium Simulator.
The packaged file-based editor at 390 px retains its 410 × 502 logical
watch, can navigate with touch and select/reselect an action and art, and
does not require horizontal page scrolling or network access.

Checks: 132 Node, eight exporter/proof, and fourteen real Chromium cases.
Neither control logic nor artwork changed. The earlier remote Native CI
verified `9dcb27211a22`; both added QA cases passed locally.

Next: the profiling alternative reproduced a 19.2 MB JavaScript heap
increase after 25 snapshots sharing a 728 KB image. Compare using reused
immutable art strings, enforce a limit for truly distinct historical PNGs,
or consider editor project serialization deduplication later.

## 20. Keep Undo responsive with large artwork

Three options from the profiling pass were sharing immutable artwork
between snapshots, capping truly distinct old artworks, or redesigning
portable serialization. This release keeps its portable format and
implements the first two. Undo/Redo snapshots copy the editable structure
without serializing the PNG for each property edit. Only distinct old
PNGs count against the 8 MB Undo allowance, so older large image edits
are trimmed first while the most recent change remains reversible.

A controlled Chromium 133 probe took 25 snapshots of one 727,886-byte
PNG. After forced garbage collection the previous heap increase was
19,232,224 bytes and 85.7 ms; reusing the immutable strings reduced the
same probe to 451,440 bytes and 10.3 ms. This is one reproducible workload,
not a whole-editor speed estimate. A real 14-image upload case verifies
the cap, the latest exact pixels surviving Undo/Redo, and bounded heap
when editing a control repeatedly.

Checks: 132 Node, eight exporter/proof, fifteen real Chromium, 25
existing Playwright browser/installer, both stock and custom native
pointer smoke. The editor-only snapshot change does not change the
firmware command guards, branch CI configuration, or portable file format.

Next QA candidates: demonstrate old/corrupt portable drafts recover
without losing the on-screen work, verify a clean packaged handoff on
the final review revision, or add an extra large-file recovery policy
only if evidence shows the current guidance is insufficient.

## 21. Verify the standalone review handoff

No new product behavior in this pass. The review options were an actual
standalone-package handoff, a backward-compatibility rehearsal, and a real
browser recovery failure check. All three passed:

- Opened a newly built offline Visual Editor ZIP in Chromium, without network.
  The four bundled looks and Pack rehearsal remain available. The Pack
  proof sheet shows Ready, Field Lock, Link lost, Request pending, and
  Long status for an example remapped button. These are editor states,
  not photographs, a running watch, or live equipment results.
- Generated an older editable project and direct profile in the real
  pre-overnight packaged editor at `52970a13a932`. The current packaged
  editor reopened the PNG and action with the older Fit default, then
  reopened its own one-file Workshop with Fill/Crop. The offline simulator
  loaded the old profile without a bridge. The current Native exporter
  compiled its Music Next → Vent assignment in the same 77 × 70 target,
  with the required one-second hold.
- Reached Chromium's real local storage quota. The editor warned the
  replacement was not saved, kept the previously saved recovery copy
  byte-for-byte, and still exported the latest large artwork and new
  assignment in a portable Workshop.

The ZIP is an editor-only review build, not a firmware image or release.
Its runtime includes the validated edits through cycle 20; nothing was
published or merged. The branch-only GitHub Native CI evidence is still
the exact `9dcb27211a22` result recorded above. Bench verification for
connected GPStar versions, battery/PMIC, and physical display and touch
remains separate.

## 22. Share the editable Workshop and actual proof in one ZIP

The next options were a genuine one-file review share, support for opening
that file directly in all three workflows, or another command-catalog
round. Implemented the first two, without adding commands. Build a share
locally from **Save workshop bundle** with `build_workshop_share.py`.
It contains the unchanged Workshop JSON, a small manifest, and the PNG
of the actual five Chromium Pack rehearsal states. It is not firmware or
a live snapshot.

Open that ZIP directly in the packaged/standalone Editor or offline
Simulator, or use it as `export_pack.py --button-profile` for a native
build, which uses the embedded source design. The reader accepts only
three known entries stored without compression, with size, location,
CRC, and artwork checks; it never extracts arbitrary paths. It
continues to accept the previous project, button profile, and Workshop
JSON formats. Invalid ZIPs retain the currently open draft and do not
change the simulator's unlock state.

The first end-to-end test assumed a loaded project opens to Pack rather
than its recorded first screen. Selecting Pack explicitly corrected the
test. The final checks passed 132 Node, nine native exporter/proof
tests, four theme validation, sixteen real Chromium Editor/Simulator
tests, and all 25 browser/installer regressions. A real ZIP produced by
the CLI compiled fixed native controls and supported both the ordinary
and maximum-art desktop pointer smoke, with 95,499 extra art bytes.

Next: build and emulate the exact overnight head from that same maximum-
art ZIP; improve keyboard operation for guarded rehearsal buttons if
needed; or test more cross-browser legacy file compatibility.

## 23. Verify real ZIP-built firmware and keyboard-only rehearsal

The exact cycle-22 app at `8479bb212bf5fbd1ce05d96a65017e051dee7c3c`
was built with ESP-IDF v5.4.3 using its generated max-art review ZIP as
the Native input, then run on esp-emu 1.4.0. The ESP32-S3 app was
4,130,736 bytes with 63,568 bytes remaining in the unchanged partition.
SHA-256 `bc60237ae615327d69cd5af98852e410090d54f06c41119315d01d1a812d4b20`.
All five real emulated frames were captured, and Music was identical
before and after holding its reassigned control while offline.

The next usability choices were fixing Editor keyboard hold parity,
making Field Lock and mapped holds accessible in the offline Simulator,
or doing another catalog expansion. Implemented the first two. Editor's
original volume shortcuts now use the currently mapped hold requirement
instead of bypassing it. In the offline Simulator, keyboard unlocking
keeps focus on the watch container rather than a command, so repeating
the held key does not activate the first control. Release, Escape, or blur cancels a hold. Mapped actions recheck
freshness and availability at completion; Field Lock still checks the
virtual link. The live path
does not gain new keyboard command triggers.

Actual Chromium cases verify short press, Escape/blur, offline blocking,
complete hold, focus, unchanged bounds, and zero bridge calls. The first
Editor test matched mixer status elements as well as the speech notice;
scoped the assertion to the notice and repeated. A final exact-head
native build and offline screenshot run are performed for the handoff.
Physical testing and release/merge remain outside this branch.

## 24. Keep uploaded art off the native backing plate

The exact prior emulated Music frame exposed a visual defect the command
smoke did not catch: the Native exporter baked a ZIP's button PNG into
the static background, then LVGL rendered the same art as a foreground
image. A few pixels outside the intended image leaked into the button
border. Evaluated separating the layers, adding a pixel-level round
trip, and replacing the entire background renderer. The first two fix
the issue without replacing existing art or modifying geometry.

The exporter temporarily hides the fixed-slot overrides only while
rendering native backing plates. It restores them for the editable
Workshop and real review previews, and leaves theme art unchanged.
The new end-to-end check proves Music's backing PNG matches stock for
a foreground-only artwork change, the compiled foreground retains its
supplied color and coordinates, and an unrelated custom More theme is
rendered from the portable source. Ordinary JSON/stock output, guard
logic, and browser keyboard paths are unchanged.

The handoff is checked against the exact branch head again before any
saved review files are refreshed. Remaining live GPStar, physical panel/
touch, and battery verification stays separate. No more code changes
are planned unless that exact-head verification finds another defect.
