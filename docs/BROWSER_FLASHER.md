# Browser flasher (development preview)

Use this tool only for the **Waveshare ESP32-S3-Touch-AMOLED-2.06 watch**
running ProtonLink. It is not a GPStar pack firmware updater. The browser can
identify the ESP32-S3 chip, but cannot distinguish all boards that use it.
Use desktop Chrome or Edge and a USB data cable. Do not connect any other
ESP32 device during installation or recovery.

This tool is awaiting a [physical bench test](BROWSER_FLASHER_BENCH.md); results belong in [issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).
The documented [command-line method](../firmware/README.md#install-a-release-zip)
is a separate fallback. Nothing installs automatically when opening the page.

## Rehearse in a browser, without hardware

The simulation-only preview uses the same installer and ZIP validator but
replaces USB and flash with in-memory substitutes. It cannot access a real
watch or GPStar pack, and mock recovery files never leave the tab. Start with
the built-in standard or settings-warning sample, or inspect a Watch ZIP and
its matching checksum. No terminal or hardware is needed by the preview user.

The preview is currently for private review, not the public installation
path. To build its static files for an approved HTTPS preview host:

```sh
python3 scripts/build_installer_preview.py build/installer-preview
```

Serve that generated directory as its own HTTPS site, not as a replacement for
the actual flasher. The standard and alternate-layout exercises are deliberately
not bootable firmware. They can only write to the virtual watch.

## Open the installer and select the release

From the source checkout, serve it on loopback:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/flasher/`. A hosted copy must use HTTPS. Do
not open `flasher/index.html` as a local file. The installer scripts are
bundled; it does not fetch a third-party library at runtime. Close other
serial tools before connecting.

Download `ProtonLink-Watch-ESP32-S3.zip` and `SHA256SUMS.txt` from the
**same** [GitHub release](https://github.com/RStevens-dev/ProtonLink/releases).
Choose the original, unextracted Watch ZIP and checksum file. A mismatch
blocks install. The integrity check does not authenticate a substituted
checksum file; get both files from the project's release page. Partition
offsets come from the ZIP; do not supply offsets manually.

## Back up, install, and restart

1. Confirm the exact board model, then use **Connect USB** in the flasher.
2. Use **Read & save full backup**. Verify that the file saved and record
   its displayed size and SHA-256. Keep these private. A raw backup can
   contain the watch's Wi-Fi credentials, settings, and factory apps.
3. Select the verified release, read any layout warning, and confirm the
   replacement before choosing **Install ProtonLink**. There is no mass
   erase. A different partition layout can still make settings unavailable.
   The warning for an otherwise valid layout does not invalidate the ZIP.
   Do not use the advanced backup bypass unless you accept the data loss risk.
4. Do not unplug while the installer is writing or verifying images. Once
   it reports that the write is complete, reboot and verify that the watch
   starts in Field Lock. If an operation fails, keep the backup and use
   the documented recovery path instead of attempting a blind restore.

## USB settings and recovery

The **Configure running watch** panel uses a separate USB connection. Close
the flasher connection first. Use the running application, not the
bootloader. The panel reads the SSID and status URL, never the password.
Choose **Keep saved password** only for the same Wi-Fi network. Saving and
restarting are separate choices. Passwords are not copied into the log.

**Restore backup** overwrites the full flash. Only use the original backup
from the exact same physical watch, with its recorded checksum and capacity.
The installer cannot verify device identity from a raw backup. Raw recovery
may not work on devices with encryption or other flash protections.

## Move settings to another watch

On a compatible development build, connect using **Configure running watch**
and choose **Export watch settings**. This JSON contains the saved watch face
and the current profile’s name, local track titles, favorites, and playlists.
It excludes Wi-Fi names and passwords, device addresses, tracks synced from
GPStar, and all other profile slots. Review your custom names before sharing it.

On the destination watch, select the profile you want to replace, engage
Field Lock, and export its current settings if you want a fallback. Connect
over USB, choose the watch settings JSON, check the replacement warning, and
choose **Import watch settings**. Restart the watch to apply the saved face.
This transfer does not send commands to GPStar, change the active profile
slot, or replace a full flash backup. If USB drops after the save starts,
reconnect and export the destination settings to check what applied. If
the profile saves but the face does not, the tool reports that separately.
Files from the browser simulator and raw flash backups use different formats.

## Building the bundled dependencies

Dependency versions are pinned in `flasher/package-lock.json`; bundled licenses
are next to the generated script. To regenerate after a dependency change:

```sh
cd flasher
npm ci
npm run vendor
```

Review the changes, then run `npm test` from the repository root.
