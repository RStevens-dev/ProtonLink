# Browser simulator laboratory

The [browser simulator](https://rstevens-dev.github.io/ProtonLink/) opens
without connecting to equipment. **Watch** shows the approved artwork,
**Pack** lets you change the virtual pack independently of the watch, and
**Tools** holds guided exercises and local settings.

Open **Tools → Start here** to practice a first connection, a dropped link,
or an unsupported control. Then choose **Show developer tools** for Live
output, Tests, Telemetry, Events, API, Faults, Compare, Replay, and Reliability.

- **Faults** can add latency or simulate a lost request, lost response,
  malformed response, or conflict. If the request never arrived, the virtual
  pack should not change. If only the reply went missing, the watch may not
  know what changed. Use **Compare** and refresh status before deciding.
- **Replay** resets the virtual bench and replays recorded local actions, not
  network packets. It does not connect to equipment.
- **API** explores simulated requests. It does not send arbitrary requests
  or save EEPROM settings on real equipment.

These profiles and timings are models, not a claim about any particular
firmware. Use the [local bridge](LIVE_INTEGRATION.md) for real telemetry.
Use the native Mac simulator to check how the watch UI behaves, and a
physical rig to verify equipment behavior.
