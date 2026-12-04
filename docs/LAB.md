# Browser simulator laboratory

The [browser bench](https://rstevens-dev.github.io/ProtonLink/) starts in
simulation. **Watch** shows approved artwork, **Pack** exposes independent
simulated physical inputs, and **Tools** shows playback metadata and bench
settings. Use **Show developer tools** to reveal Live output, Tests, Telemetry,
Events, API, Faults, Compare, Replay and Reliability.

Use **Faults** to try latency, request or response loss, malformed responses
and conflicts without touching equipment. A dropped request does not change
the modeled pack; a dropped response can leave the cached watch state behind
it. Use **Compare** and reconcile before interpreting an unknown outcome.
Capability profiles and timing are illustrative, not firmware or hardware
certification.

**Replay** records local action intents rather than raw packets and resets
the virtual bench. The API explorer is a simulation, not a way to send
arbitrary equipment requests or save EEPROM settings. For real read-only
telemetry use the [explicit local bridge](LIVE_INTEGRATION.md). The native
Mac simulator remains the reference for watch interaction parity.
