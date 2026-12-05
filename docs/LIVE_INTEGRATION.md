# Connecting to equipment

The physical watch connects directly to GPStar. It does not use the bridge.
The browser and Mac simulators start offline. To use either with your rig,
join the computer to the GPStar network and run the bridge on that computer.

## Start read-only

Choose this mode if you only want to see what the equipment is doing. From
the ProtonLink folder on your computer, run:

```sh
python3 scripts/live_bridge.py --host YOUR_ATTENUATOR_HOSTNAME
```

Enter the Attenuator's hostname or private IPv4 address, without `http://` or
`/status`. If the Attenuator uses a port other than 80, set `--upstream-port`.
The bridge accepts connections only from this computer. Its default port is
8080; use `--port` to change it. The bridge checks the hostname at startup and
looks it up again for every request.

- **Browser:** Open [the local simulator](http://127.0.0.1:8080/simulator/).
  Choose **Equipment connection → Connect via local bridge**. The public
  simulator on GitHub Pages is for offline simulation, not live operation.
- **Mac:** Run `./ProtonLinkDesktop --live`. If you changed the bridge port,
  use the same number with the app's `--bridge-port` option.
- **Watch:** Use the [watch connection instructions](../firmware/README.md#direct-telemetry).

The browser checks `/status` through the bridge. It can also listen directly
for GPStar updates over WebSocket when available, but keeps checking status
without it. The animation illustrates the reported state; it does not measure
the pack lights. **Return to simulation** stops live updates and retries.

## Opt in to commands only when needed

If you intend to control your rig, start the bridge with `--enable-commands`.
On Mac, use `--live-control` instead of `--live`. You do not need to run a
separate read-only session first.

Field Lock, recent status, supported routes, and the pack's current state
still determine which actions are available. If a command is acknowledged,
check the next status update or the pack itself to confirm that it worked.
Commands interrupted by a lost connection are not replayed. Controls for
unsupported or unknown capabilities stay off.

See [compatibility](COMPATIBILITY.md) and [troubleshooting](TROUBLESHOOTING.md).
