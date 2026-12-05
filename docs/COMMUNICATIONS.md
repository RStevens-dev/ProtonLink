# Communications console

In the browser, open **Tools → Show developer tools → Live output** to see
what the simulated watch and Attenuator send each other. This is not a packet
capture, and the timestamps do not measure network latency. If you explicitly
connect to your equipment, the same tools can show real bridge exchanges.
See [live integration](LIVE_INTEGRATION.md). ProtonLink sends requests to the
Attenuator, not directly to the pack.

## Source evidence

- [Attenuator routes](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webrouting.h)
- [Attenuator handlers](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webhandler.h)
- [Shared response helper](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/SharedLib/WebRouter/include/WebRouter.h)
- [Upstream Web API documentation](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/WEB_API_REFERENCE.md)

A real action handler returns `{"status":"success"}` when it acknowledges a
request. The upstream mock returns `{"success":true}` instead. Use
`GET /status` or a `/ws` update to see whether anything changed. Offline
simulation models only some status fields and does not open a real socket.
Optional sensors, legacy fields, stream names, and firmware differences
should be checked on the actual rig.

## Example

1. The watch sends `GET /status`; the Attenuator returns HTTP 200 and its current state.
2. If playback needs to change, the watch sends `PUT /music/startstop`.
3. The Attenuator replies with HTTP 200 and `{"status":"success"}`. That is an acknowledgement, not proof that playback changed.
4. The Attenuator sends a `/ws` text frame with the new `musicPlaying` value. The watch can read `GET /status` again to reconcile its view.

If Field Lock or an equipment-state check blocks a command, no HTTP request
is sent. The bench can simulate faults such as a conflict, delay, or dropped
response, but not every upstream error or its exact timing. While the watch
is offline, the virtual pack can still change. A simulated reconnect reads
its status and shows a simulated WebSocket handshake. Automatic polling is
off by default. You can export the latest 1,000 events as JSON.

The test suite covers route selection, raw track IDs, acknowledgement format,
locks, duplicate playback toggles, and reconnects. Those tests do not certify
compatibility with physical GPStar equipment.
