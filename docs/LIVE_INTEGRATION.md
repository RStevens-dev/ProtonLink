# Connecting to equipment

The physical watch connects to the Attenuator directly; it does not need this
bridge. The browser bench and Mac simulator start in simulation. Use the
bridge only on a computer joined to the Attenuator's network.

## Start read-only

From the ProtonLink source checkout:

```sh
python3 scripts/live_bridge.py --host YOUR_ATTENUATOR_HOSTNAME
```

Use your Attenuator's resolvable hostname or private IPv4 address, without
`http://` or `/status`. Use `--upstream-port` if the Attenuator is not on port
80. The bridge only listens on loopback; `--port` changes its default port of
8080. It validates the host at startup and resolves it again for each proxied
request.

- **Browser:** Open [the local simulator](http://127.0.0.1:8080/simulator/),
  choose **Equipment connection → Connect via local bridge**. Do not launch
  live mode from the public GitHub Pages URL.
- **Mac:** Start the unpacked simulator with `./ProtonLinkDesktop --live`.
  Match `--bridge-port` to the bridge if you changed its listener port.
- **Watch:** See [direct telemetry](../firmware/README.md#direct-telemetry).

Browser live mode polls `/status` through the bridge and can subscribe directly
to the Attenuator WebSocket when available. Polling continues without the socket.
Fresh, complete status is authoritative; animated lights are an illustration,
not measured LED output. **Return to simulation** stops live polling and socket
retries.

## Opt in to commands only when needed

Restart the bridge with `--enable-commands` for eligible operations. On Mac
also use `--live-control` instead of `--live`. Live requests are subject to
Field Lock, fresh status, route allowlists and equipment-state checks. An
acknowledgement does not prove the state changed; verify it in subsequent
telemetry. No queued command is replayed after reconnect. Unsupported or
unknown capabilities remain blocked.

See [compatibility](COMPATIBILITY.md) and [troubleshooting](TROUBLESHOOTING.md).
