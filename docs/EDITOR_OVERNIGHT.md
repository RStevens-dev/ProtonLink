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
