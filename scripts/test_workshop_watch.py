#!/usr/bin/env python3
"""Boot the synthetic Parade Workshop ZIP in Espressif's ESP32-S3 emulator."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from zipfile import ZipFile

from PIL import Image, ImageChops, ImageStat

# Virtual seconds on the watch. Coordinates are in the physical 410 × 502 display.
TOUCH = [(5, 8, 205, 205), (10, 10.6, 205, 149), (14, 16, 105, 218),
         (19, 19.6, 200, 374), (24, 24.6, 328, 446)]
SHOTS = [(4, "locked"), (9, "pack"), (12, "parade"), (17, "after-offline-hold"),
         (21, "returned"), (27, "stock-more")]
WATCH_ZIP = "ProtonLink-Watch-ESP32-S3.zip"
BADGE = (169, 108, 241, 150)


def cosim(out, port, touch_schedule=TOUCH, captures=SHOTS, clock=lambda seconds: seconds):
    # Installed separately from the official, pinned emulator source.
    from cosim_tcp import wire
    from cosim_tcp.device import Device, Session
    from cosim_tcp.devices.lcd_view import LcdView

    class Touch(Device):
        def __init__(self, panel):
            super().__init__(None)
            self.panel = panel
            self.cursor = 0
            self.pressed = False
            self.position = (0, 0)
            self.captured = set()

        def claims(self):
            return [wire.i2c_claim(0x38, 14, 15), wire.gpio_claim(1 << 38)]

        def start(self, _now):
            self.bus.drive(38, 1)

        def tick(self, now):
            seconds = clock(now / 1e9)
            position = next(((x, y) for a, b, x, y in touch_schedule if a <= seconds < b), None)
            if bool(position) != self.pressed:
                if position:
                    self.position = position
                self.pressed = bool(position)
                self.bus.drive(38, not self.pressed)
            for when, name in captures:
                if seconds >= when and name not in self.captured and self.panel.panel.width >= 432:
                    self.captured.add(name)
                    w, h, rows = self.panel.render()
                    frame = Image.frombytes("RGB", (w, h), b"".join(rows))
                    frame.crop((22, 0, 432, 502)).save(out / f"{name}.png")
                    print(f"Captured {name} at virtual second {seconds:.2f}", flush=True)

        def i2c(self, request):
            if request.write:
                self.cursor = request.write[0]
            x, y = self.position
            registers = {2: int(self.pressed), 3: x >> 8, 4: x & 255, 5: y >> 8,
                         6: y & 255, 7: 64, 8: 32}
            return True, bytes(registers.get(i, 0) for i in range(self.cursor, self.cursor + request.read_len))

    panel = LcdView(argparse.Namespace(cs=12, dc=None, out=str(out / "panel.png"), every=100.0))
    result = Session(port, [panel, Touch(panel)], name="ProtonLink Workshop CI").run()
    if result:
        raise RuntimeError(str(result))


def assemble(workshop, destination):
    package = workshop / "watch" / WATCH_ZIP
    digest = (workshop / "watch" / "SHA256SUMS.txt").read_text().split()
    assert digest == [hashlib.sha256(package.read_bytes()).hexdigest(), WATCH_ZIP]
    flash = bytearray(b"\xff" * (16 * 1024 * 1024))
    with ZipFile(package) as zipped:
        args = json.loads(zipped.read("flasher_args.json"))
        assert args["flash_settings"]["flash_size"].upper() == "16MB"
        entries = sorted((int(address, 0), name) for address, name in args["flash_files"].items())
        assert [address for address, _ in entries] == [0, 0x8000, 0x50000]
        end = 0
        for address, name in entries:
            payload = zipped.read(name)
            assert end <= address < address + len(payload) <= len(flash)
            end = address + len(payload)
            flash[address:end] = payload
    destination.write_bytes(flash)


def verify_manifest(workshop):
    report = json.loads((workshop / "layout-manifest.json").read_text())
    pack, parade = report["pages"]
    assert (pack["name"], parade["name"]) == ("Pack", "Parade")
    assert any(b["route"] == 1 and b["target"] == "page-parade-fixture" for b in pack["buttons"])
    vent = next(b for b in parade["buttons"] if b["id"] == "fixture_vent")
    assert vent["action"] == "vent" and vent["hold_ms"] == 1000 and vent["route"] == -1
    assert vent["touch"] == {"x": 100, "y": 213, "w": 210, "h": 81}
    assert vent["art"] == {"x": 132, "y": 225, "w": 146, "h": 54}
    assert any(b["route"] == 0 for b in parade["buttons"])
    assert any(f["binding"] == "pack_temperature" and f["rig"] == "all" for f in parade["fields"])


def distance(a, b, box=None):
    if box:
        a, b = a.crop(box), b.crop(box)
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


def verify_frames(workshop, out):
    def image(name):
        with Image.open(name) as frame:
            assert frame.size == (410, 502), name
            return frame.convert("RGB")

    frames = {name: image(out / f"{name}.png") for _, name in SHOTS}
    ref = image(workshop / "page-01.png")
    assert distance(frames["parade"], ref, BADGE) < 7, "Custom badge not rendered by native firmware"
    for name in ("locked", "pack", "returned", "stock-more"):
        assert distance(frames["parade"], frames[name]) > 8, f"Did not navigate: {name}"
    assert distance(frames["pack"], frames["returned"]) < 1, "Return button did not reach Pack"
    # The held offline touch is inside the authored touch area, but outside its art.
    # On the offline watch it must have no visible effect or accidental navigation.
    assert distance(frames["parade"], frames["after-offline-hold"]) < 1, "Offline hold changed the screen"
    assert distance(frames["stock-more"], frames["returned"]) > 8, "Stock recovery navigation failed"


def run(workshop, out, emulator, cosim_tools):
    out.mkdir(parents=True, exist_ok=True)
    verify_manifest(workshop)
    image = out / "flash.bin"
    assemble(workshop, image)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "PYTHONPATH": str(cosim_tools)}
    with (out / "serial.log").open("wb") as uart, (out / "cosim.log").open("wb") as panel:
        proc = subprocess.Popen([str(emulator), "--chip", "esp32s3", "--firmware", str(image),
             "--psram-size", "8M", "--i2c-dev", "1:0x38,fill=0", "--cosim-tcp",
             f"127.0.0.1:{port}", "--console", "auto"], stdout=uart, stderr=subprocess.STDOUT)
        peer = None
        try:
            deadline = time.monotonic() + 100
            while f"listening on 127.0.0.1:{port}" not in (out / "serial.log").read_text(errors="replace"):
                assert proc.poll() is None and time.monotonic() < deadline, "Emulator did not start"
                time.sleep(.05)
            peer = subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "--cosim", str(port),
              "--out", str(out)], env=env, stdout=panel, stderr=subprocess.STDOUT)
            while not (out / "stock-more.png").is_file():
                assert peer.poll() is None and proc.poll() is None and time.monotonic() < deadline, "Missing emulator frame"
                time.sleep(.1)
            # Last capture writes before poll notices the file; wait for the completed write.
            time.sleep(.25)
        finally:
            for child in (proc, peer):
                if child is not None and child.poll() is None:
                    child.terminate()
                    try:
                        child.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait()
    uart = (out / "serial.log").read_text(errors="replace")
    assert "Returned from app_main()" in uart
    for failure in ("Guru Meditation", "abort()", "Invalid generated layout", "No artwork memory"):
        assert failure not in uart, failure
    verify_frames(workshop, out)
    print("ESP32-S3 rendered authored artwork, navigated Pack → Parade → Pack → More, and stayed offline on a held command.")


if __name__ == "__main__":
    argp = argparse.ArgumentParser(description=__doc__)
    argp.add_argument("--build", type=Path)
    argp.add_argument("--out", type=Path, required=True)
    argp.add_argument("--emulator", type=Path)
    argp.add_argument("--cosim-tools", type=Path)
    argp.add_argument("--cosim", type=int, help=argparse.SUPPRESS)
    args = argp.parse_args()
    if args.cosim:
        cosim(args.out, args.cosim)
    elif all((args.build, args.emulator, args.cosim_tools)):
        run(args.build.resolve(), args.out.resolve(), args.emulator.resolve(), args.cosim_tools.resolve())
    else:
        argp.error("--build, --emulator, and --cosim-tools are required")
