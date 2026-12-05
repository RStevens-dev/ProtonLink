# Browser flasher bench record

Use this checklist for [issue #35](https://github.com/RStevens-dev/ProtonLink/issues/35).
The automated browser test simulates USB and storage. It does not tell us
whether a real watch connects, starts after installation, or restores its
previous firmware.

## Before the session

- Use the exact Waveshare ESP32-S3-Touch-AMOLED-2.06 model and a known-good USB
  data cable. Do not attach a pack, wand, or other ESP32 board to the computer.
- Record the candidate commit and release identifier, watch board revision and
  storage capacity, operating system, and Chrome or Edge version. Use
  only approved artifacts and the checksum file from that same build.
- Use an authorized spare or a watch approved for full recovery testing. Stop
  if the device has unsupported flash protection, an unrecognized capacity,
  unstable power, or a backup you cannot verify. Do not skip the backup.
- Keep all raw flash images, logs containing personal data, and Wi-Fi settings
  private. Report what happened, not the files themselves. Test whether settings
  survive with a throwaway profile that contains nothing private.

## Get a development candidate

Open the [Native watch build runs](https://github.com/RStevens-dev/ProtonLink/actions/workflows/native-watch.yml?query=branch%3Adev)
for the exact `dev` commit being tested. When the workflow has produced
`protonlink-watch-bench-candidate`, download and unzip that **outer** artifact.
Keep its Watch ZIP unextracted and select it with the included
`SHA256SUMS.txt`. Record the commit from `BENCH-BUILD.txt`. A GitHub
sign-in may be needed. This is a test build, not a public release. Downloading it does not install it
or grant permission to flash a watch.

## Test and record

Follow the [browser installer instructions](BROWSER_FLASHER.md). Mark each row
**pass**, **fail**, or **not run**, and include what the watch actually did.
Use a fresh page after changing sources. Do not intentionally unplug a device
while it is writing.

| Check | Expected observation | Result |
| --- | --- | --- |
| Board and USB connection | Browser finds the watch; flasher agrees with its documented ESP32-S3 capacity. | |
| Full backup saved | Download completes with the exact displayed byte count; an independently computed SHA-256 matches the on-screen value. | |
| Wrong checksum while selecting a release | Installer rejects the mismatch before any write. | |
| Valid release and backup confirmation | Installer lists the correct images and keeps Install disabled until required confirmations are supplied. | |
| Install and reboot | Install completes; reboot exits the bootloader and ProtonLink boots to Field Lock. | |
| USB configuration | A compatible running build accepts test settings, applies after a separate restart, and does not echo the password in the UI or log. | |
| Settings-preserving update | Reboot before and after a supported same-layout update; record whether the disposable settings remained intact. | |
| Valid alternate layout, if applicable | A verified package with a different settings layout shows the advisory; do not write an unapproved image to test a warning. | |
| Wrong recovery digest | Restore refuses before writing. | |
| Exact original backup restored | Confirm recovery from this physical watch's own backup; reboot and confirm the prior application works. | |

After a physical pass, note which browser/OS combinations actually passed.
Do not publish the browser installer as the recommended path until those
results are recorded. Keep the [command-line fallback](../firmware/README.md#install-a-release-zip)
documented and independently usable. If a later hosted copy uses HTTPS,
open that exact URL, select the files, and test the USB chooser before
recommending it. A page that loads can still fail to access USB.
