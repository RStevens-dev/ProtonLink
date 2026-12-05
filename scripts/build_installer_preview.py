"""Create the buildless, simulation-only ProtonLink installer preview."""

import argparse
import re
from pathlib import Path
from shutil import copyfile, copytree

ROOT = Path(__file__).resolve().parents[1]
FLASHER = ROOT / "flasher"
PREVIEW = FLASHER / "preview"
INTRO = """<section aria-labelledby="previewTitle">
<h2 id="previewTitle">Try the installer without a watch</h2>
<p><strong>Simulation only.</strong> This HTTPS preview cannot see USB, write to a watch,
or contact a GPStar pack. Virtual flash and backups stay in memory in this tab.
The sample packages are not firmware and cannot be downloaded.</p>
<ol><li>Confirm the virtual board and connect the virtual watch.</li>
<li>Create and confirm its virtual backup.</li>
<li>Load a sample below or select a ProtonLink Watch ZIP and matching
SHA256SUMS.txt to inspect. Confirm the simulated install.</li>
<li>Use the restore section to restore the virtual backup.</li></ol>
<button id="demoNormal" type="button">Load standard sample</button>
<button id="demoMoved" type="button" class="secondary">Load settings-warning sample</button>
<p id="demoResult" role="status"></p></section>"""


def replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected exactly one installer preview marker: {old}")
    return text.replace(old, new, 1)


def build(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    for name in ("styles.css", "app.js", "package.js", "portable.js"):
        copyfile(FLASHER / name, out / name)
    copyfile(PREVIEW / "device-mode.js", out / "device-mode.js")
    copyfile(PREVIEW / "exercise.js", out / "exercise.js")
    vendor = out / "vendor"
    vendor.mkdir(exist_ok=True)
    copyfile(FLASHER / "vendor" / "usb.js", vendor / "usb-bundle.js")
    copyfile(PREVIEW / "virtual-usb.js", vendor / "usb.js")
    copyfile(FLASHER / "vendor" / "usb.js.LEGAL.txt", vendor / "usb-bundle.js.LEGAL.txt")
    copytree(FLASHER / "vendor" / "licenses", vendor / "licenses", dirs_exist_ok=True)

    page = (FLASHER / "index.html").read_text(encoding="utf-8")
    page = replace_once(page, "<title>ProtonLink Web Flasher</title>", "<title>ProtonLink Installer Preview</title>")
    page = replace_once(page, "WATCH INSTALLER / DEVELOPMENT PREVIEW", "INSTALLER REHEARSAL / VIRTUAL WATCH")
    page = replace_once(page, "</header><section", "</header>" + INTRO + "<section")
    descriptions = {
        "01 / Connect watch": "Identify the virtual Waveshare ESP32-S3-Touch-AMOLED-2.06. No USB chooser is used.",
        "02 / Preserve original firmware": "Create an in-memory copy of the virtual flash. It contains no real data and is not downloaded.",
        "04 / Restore original firmware": "Restore uses the in-memory virtual backup created above. It cannot affect a real watch.",
    }
    for title, description in descriptions.items():
        page, count = re.subn(rf"(<h2>{re.escape(title)}</h2>)<p[^>]*>.*?</p>",
                              lambda m: m[1] + f"<p>{description}</p>", page)
        if count != 1:
            raise ValueError(f"Preview section changed: {title}")
    substitutions = (
        ("I confirm this is the Waveshare 2.06-inch ESP32-S3 board.", "I confirm the virtual Waveshare 2.06-inch board."),
        (">Connect USB<", ">Connect virtual watch<"),
        ("Read &amp; save full backup", "Create virtual backup"),
        ("I have confirmed the downloaded backup exists and has the displayed size.", "I have confirmed the virtual backup is ready."),
        ("<details><summary>Advanced: skip backup", "<details hidden inert><summary>Advanced: skip backup"),
        ("I understand this replaces the factory watch application, and have selected the intended ProtonLink build.", "I understand this changes only virtual flash."),
        (">Install ProtonLink<", ">Run simulated install<"),
        ('<label>Raw backup <input', '<label hidden inert>Virtual backup <input'),
        ("This is the original full backup from this exact device; I authorize overwriting all flash.", "Restore the original virtual flash using this tab’s backup."),
        (">Restore backup<", ">Restore virtual backup<"),
        ("<section><h2>05 / Configure running watch", "<section hidden inert><h2>05 / Configure running watch"),
        ("Reboot watch &amp; disconnect", "Reboot virtual watch &amp; disconnect"),
        ('<small>Local processing. The flasher, ZIP library and checksum code are bundled. No firmware, backup or password is uploaded. Development preview; a physical-watch validation pass is still pending. <a href="../simulator/">Back to simulator</a>.</small>',
         '<small>Rehearsal only. Selected files are processed in your browser. '
         '<a href="https://github.com/RStevens-dev/ProtonLink/blob/dev/docs/BROWSER_FLASHER.md">Development installer notes</a>.</small>'),
        ('<script type="module" src="./app.js"></script>', '<script type="module" src="./app.js"></script><script type="module" src="./exercise.js"></script>'),
    )
    for old, new in substitutions:
        page = replace_once(page, old, new)
    (out / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
