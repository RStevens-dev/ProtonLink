# Browser flasher (development preview)

Use desktop Chrome or Edge and a USB data cable. Install only on the exact
**Waveshare ESP32-S3-Touch-AMOLED-2.06 watch**. This tool does not update your
GPStar pack or wand. It can recognize the ESP32-S3 chip, but cannot tell which
board contains it. Unplug all other ESP32 devices before you install or recover
a watch.

The [Beta 2 bench report](https://github.com/RStevens-dev/ProtonLink/issues/35#issuecomment-7440617844) covers the owner’s GPStar I reference setup, including backup, install, USB settings, and recovery. It does not verify a hosted copy of the installer. Use the [bench checklist](BROWSER_FLASHER_BENCH.md) for additional setups and record results in [issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).
The documented [command-line method](../firmware/README.md#install-a-release-zip)
is a separate fallback. Nothing installs automatically when opening the page.

## Rehearse in a browser, without hardware

The practice installer checks ZIP files like the real one, but it writes only
to a simulated watch. It cannot reach a real watch or pack, and simulated
recovery files stay in the tab. Choose a built-in sample to practice a normal
update or one that warns about settings loss. You can also inspect a Watch ZIP
with its matching checksum. Using the preview does not require a terminal.

The preview is currently for private review, not the public installation
path. To build its static files for an approved HTTPS preview host:

```sh
python3 scripts/build_installer_preview.py build/installer-preview
```

Serve that generated directory as its own HTTPS site, not as a replacement for
the actual flasher. The standard and alternate-layout exercises are deliberately
not bootable firmware. They can only write to the virtual watch.

## Open the installer and select the release

Open a terminal in the ProtonLink source folder and run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/flasher/` in your browser. A hosted copy needs
HTTPS. Do not open `flasher/index.html` from your file manager. The installer
includes its scripts and does not download extra libraries while you use it.
Close any other app using the watch's USB serial connection.

Download `ProtonLink-Watch-ESP32-S3.zip` and `SHA256SUMS.txt` from the
**same** [GitHub release](https://github.com/RStevens-dev/ProtonLink/releases).
Select both files without unzipping the Watch ZIP. The installer blocks a
checksum mismatch, but a checksum cannot prove the files are authentic.
Get both from the project's release page. The ZIP tells the installer where
the firmware goes, so you do not need to enter any flash addresses.

## Back up, install, and restart

1. Confirm the exact board model, then use **Connect USB** in the flasher.
2. Use **Read & save full backup**. Verify that the file saved and record
   its displayed size and SHA-256. Keep these private. A raw backup can
   contain the watch's Wi-Fi credentials, settings, and factory apps.
3. Select the verified release, read any layout warning, and confirm the
   replacement before choosing **Install ProtonLink**. The installer does not
   erase the whole watch. A new flash layout can still leave your settings
   unavailable. If the ZIP otherwise checks out, the layout change is a
   warning, not a reason to block installation. Do not skip the backup unless
   you accept the risk of losing your data.
4. Do not unplug while the installer is writing or verifying images. Once
   it reports that the write is complete, reboot and verify that the watch
   starts in Field Lock. If anything fails, keep the backup and check the
   recovery instructions below before writing anything else.

## USB settings and recovery

The **Configure running watch** panel uses a separate USB connection. Close
the flasher connection first. Let ProtonLink start normally before connecting here. The panel reads the
Wi-Fi name and status address, never the password.
Choose **Keep saved password** only for the same Wi-Fi network. Saving and
restarting are separate choices. Passwords are not copied into the log.

**Restore backup** replaces everything in the watch's flash storage.
Use only the original backup from that same physical watch, with its recorded
checksum and capacity. The installer cannot tell which watch a backup came
from. This recovery method may not work on encrypted or write-protected flash.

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

The exact library versions are recorded in `flasher/package-lock.json`.
Their licenses are next to the generated script. To rebuild the script
after a library changes:

```sh
cd flasher
npm ci
npm run vendor
```

Review the changes, then run `npm test` from the repository root.
