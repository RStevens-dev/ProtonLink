# Architecture

| Layer | Current implementation |
| --- | --- |
| Watch and native Mac UI | LVGL at 410 × 502 logical pixels, with generated artwork and separate live labels, gestures and button states. The Mac simulator builds the shared UI with a mock backend by default. |
| Browser bench | Static HTML/CSS and ES modules. The approved artwork renderer is the only watch layout; the equipment bench and developer tools are separate from it. |
| State | Decoded telemetry, capabilities, freshness and connection generation. A missing field is unknown, not a false value or a permission to write. |
| Command policy | Field Lock, link freshness, capability and equipment-state checks, guarded gestures, queue invalidation and outcome reconciliation. UI assets never grant access. |
| Transport | Native watch polls the Attenuator directly. Browser and Mac use the loopback bridge when live; browser can also use a direct Attenuator WebSocket for updates. Mac defaults to its in-process simulator. |
| Storage | Watch saves configuration and per-profile library state in NVS. Native Mac simulation uses in-memory stores. Browser data is local to the origin. |

Keep requests out of UI widgets. Invalidate queued work on a link interruption,
never replay or automatically undo a request, and retire stale session data.
Current watch source may rearm after fresh telemetry when still unlocked and
outside connection tools; the published Beta 1 behavior is different. See
[release status](RELEASE_STATUS.md).

For source entry points and checks, see [development](DEVELOPMENT.md). For the
rendering and export pipeline, see [asset-driven UI](ASSET_DRIVEN_UI.md).
Mic/voice is not a supported command path. Native and simulated behavior must
be validated independently; see the [bench checklist](ROADMAP.md#hardware-acceptance-checklist).
