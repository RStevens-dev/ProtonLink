# Architecture

The physical watch, Mac simulator, and browser bench share design and behavior
where practical. They do not all use the same renderer or network path.

| Part | How it works |
| --- | --- |
| Watch and Mac simulator | Both build the same LVGL UI at 410 × 502 logical pixels. Generated artwork provides the background; live labels, touch gestures, and button states are separate. Mac uses a local simulation unless live mode is requested. |
| Browser bench | Static HTML, CSS, and JavaScript. It draws one approved watch layout from artwork; the virtual equipment and developer tools sit outside it. |
| Equipment state | Each client uses decoded status, reported capabilities, freshness, and the current connection session. Missing values stay unknown. They do not count as false or grant permission to send a request. |
| Command checks | Field Lock, fresh status, rig capabilities, and equipment state decide what is allowed. A gesture or image never grants access on its own. |
| Live connection | The watch polls the Attenuator directly. Browser and Mac use the local bridge; the browser can also receive Attenuator WebSocket updates. |
| Storage | The watch stores its configuration and per-profile library in NVS (on-device storage). Mac's simulated catalog uses memory. Browser preferences stay with the site address that saved them. |

UI widgets should ask the command layer to perform an action, not send network
requests themselves. If the link drops, clear queued work and discard data tied
to the old connection. Do not replay or automatically undo a request.

Current watch source can rearm after receiving fresh telemetry if the watch
is still unlocked and outside Connection tools. The published Beta 1 behaves
differently; see [release status](RELEASE_STATUS.md). Microphone or voice
control is not supported.

See [development](DEVELOPMENT.md) for entry points and tests, and
[asset-driven UI](ASSET_DRIVEN_UI.md) for the artwork pipeline. Test physical
and simulated behavior separately with the
[bench checklist](ROADMAP.md#hardware-acceptance-checklist).
