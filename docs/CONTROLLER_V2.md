# Controller V2 alpha

**Historical reference.** This page describes the native alpha, not current
navigation or live support. See the [native navigation guide](../firmware/README.md#native-navigation)
and [compatibility](COMPATIBILITY.md) for the beta.

The 410 × 502 LVGL layout had Field Lock and five pages: Pack, Audio, Music,
Stream, and System. Unlocking opened Music by default. **System → Setup →
Default Screen** saved a different home page in the watch's existing display
settings. **System → Legacy** opened Industrial Control.

Music had a clickable track readout, a shared play/pause/resume button, and
separate stop and skip buttons. Stream had eight icon-only buttons, including
a simplified red C9 and a Halloween face. Pack and stream commands needed a
one-second hold. Moving or releasing early, changing pages, losing the link,
or getting busy or ineligible status canceled the hold. The UI highlighted the
stream reported by the equipment, not the one just requested. Queuing and
capability checks still applied.

## Alpha acceptance

The following was the alpha test plan, not a record of completed tests:

- Build ESP32 firmware and run native desktop smoke tests on the pull request.
- On hardware, check page navigation, button geometry, corner clipping, lock/reconnect behavior, and whether a chosen home page survives a restart.
- In simulation, exercise short holds, dragged holds, completed holds, blocked streams, rejected commands, and link loss.
- On the reference GPStar I rig, check read-only telemetry. Remote stream changes were not supported on that rig for this alpha.
- On a controlled bench, record board and touch revisions, firmware versions, memory, and command outcomes. The alpha plan called for verifying telemetry before trying experimental live controls.

The alpha was not ready for field use. Browser parity, final icons, and
physical verification remained open when this plan was written.
