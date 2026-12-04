# Controller V2 alpha

**Historical alpha reference.** Its navigation and limitations are not current. See [native navigation](../firmware/README.md#native-navigation) and [compatibility](COMPATIBILITY.md) for the approved beta.

Native 410 × 502 LVGL layout: Field Lock plus Pack, Audio, Music, Stream and System. Music is the initial unlock destination; System → Setup → Default Screen saves one of five pages in existing display NVS flags (migration defaults to Music). Legacy Industrial Control remains available via System → Legacy.

Music uses a clickable track readout, combined play/pause/resume, separate stop and skip controls. Stream has eight icon-only buttons, including simplified red C9 and Halloween face. One-second holds apply to pack and stream commands; movement, release, page changes, link loss, busy state or ineligible telemetry cancel. Selection reflects reported stream, not a requested value. Unsupported options stay disabled. Existing queue and capability checks remain authoritative.

## Alpha acceptance

- Run native desktop smoke tests and ESP32 build on PR.
- Verify all pages, button geometry, corner clipping, lock/reconnect, Music default and changing/persisting the default on hardware.
- Test short/dragged holds, confirmed holds, blocked streams, rejection and link loss with simulated equipment first.
- Verify read-only telemetry on GPStar Gen 1; remote stream changes are not supported on reference rig.
- Enable experimental live control only on a controlled bench after read-only verification. Record board revision, touch controller, firmware versions, memory and command outcomes.

This is a native alpha, not a field-ready release. Browser simulator parity, final icon polish and physical validation remain outstanding.
