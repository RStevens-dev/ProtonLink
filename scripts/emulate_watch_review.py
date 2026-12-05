"""Capture local 410x502 watch screenshots from an ESP-IDF build, never a device."""
import argparse
import hashlib
import json
from pathlib import Path
import socket
import subprocess
import sys

from PIL import Image, ImageChops

DISPLAY_RECT = (22, 0, 432, 502)
FLASH_SIZE = 16 * 1024 * 1024
APP_MAX = 4 * 1024 * 1024
OFFSETS = (0, 0x8000, 0x50000)
CAPTURES = ((4, "field-lock"), (10, "music-offline"),
            (16, "music-after-offline-hold"), (21, "pack"), (26, "audio"))
TOUCHES = ((5, 8, 205, 205), (12, 15, 336, 282),
           (18, 18.5, 76, 445), (23, 23.5, 163, 445))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def compose(build, sdkconfig, output):
    config = set(sdkconfig.read_text().splitlines())
    for key in ("WIFI_SSID", "WIFI_PASSWORD", "STATUS_URL"):
        if f'CONFIG_PROTONLINK_{key}=""' not in config:
            raise ValueError("Use a no-credentials firmware build for offline emulation")
    flasher = json.loads((build / "flasher_args.json").read_text())
    files = sorted((int(offset, 0), name) for offset, name in flasher["flash_files"].items())
    if tuple(offset for offset, _ in files) != OFFSETS or flasher["flash_settings"]["flash_size"].upper() != "16MB":
        raise ValueError("Not the expected 16 MiB ProtonLink watch flash layout")
    flash = bytearray(b"\xff" * FLASH_SIZE)
    previous_stop = app_size = 0
    app_sha = None
    for offset, name in files:
        path = (build / name).resolve()
        if not path.is_relative_to(build.resolve()):
            raise ValueError("Flasher entry points outside the supplied build")
        data = path.read_bytes()
        stop = offset + len(data)
        if not data or offset < previous_stop or stop > FLASH_SIZE:
            raise ValueError("Flasher entries overlap or exceed this flash")
        if offset == OFFSETS[-1]:
            app_size, app_sha = len(data), hashlib.sha256(data).hexdigest()
            if app_size > APP_MAX:
                raise ValueError("Application exceeds the fixed 4 MiB slot")
        flash[offset:stop] = data
        previous_stop = stop
    output.write_bytes(flash)
    return {"app_bytes": app_size, "app_sha256": app_sha, "app_free_bytes": APP_MAX - app_size}


def panel_child(tools, directory, port):
    sys.path.insert(0, str(tools))
    from cosim_tcp import wire
    from cosim_tcp.device import Device, Session
    from cosim_tcp.devices.lcd_view import LcdView

    class OfflineTouch(Device):
        def __init__(self, panel):
            super().__init__(None)
            self.panel = panel
            self.cursor = 0
            self.position = (205, 205)
            self.pressed = False
            self.captured = set()
            self.touch_reads = 0

        def claims(self):
            return [wire.i2c_claim(0x38, 14, 15), wire.gpio_claim(1 << 38)]

        def start(self, now):
            self.bus.drive(38, 1)

        def tick(self, now):
            for seconds, name in CAPTURES:
                if now >= seconds * 10**9 and name not in self.captured and self.panel.panel.width >= 432:
                    w, h, rows = self.panel.render()
                    if (w, h) != (432, 502):
                        raise ValueError(f"Unexpected emulated panel size {(w, h)}")
                    frame = Image.frombytes("RGB", (w, h), b"".join(rows))
                    frame.crop(DISPLAY_RECT).save(directory / (name + ".png"))
                    self.captured.add(name)
                    print(f"Captured {name} at {now} ns", flush=True)
            pos = next(((x, y) for start, stop, x, y in TOUCHES
                        if start * 10**9 <= now < stop * 10**9), None)
            if pos:
                self.position = pos
            if bool(pos) != self.pressed:
                self.pressed = bool(pos)
                self.bus.drive(38, 0 if pos else 1)

        def i2c(self, req):
            if req.write:
                self.cursor = req.write[0]
            if self.pressed and self.cursor == 3 and req.read_len:
                self.touch_reads += 1
            x, y = self.position
            regs = {2: int(self.pressed), 3: x >> 8, 4: x & 255,
                    5: y >> 8, 6: y & 255, 7: 64, 8: 32}
            return True, bytes(regs.get(i, 0) for i in range(self.cursor, self.cursor + req.read_len))

    lcd = LcdView(argparse.Namespace(cs=12, dc=None, out=str(directory / "raw-panel.png"), every=30.0))
    touch = OfflineTouch(lcd)
    failures = Session(port, [lcd, touch], name="ProtonLink isolated watch proof").run()
    if failures or touch.touch_reads == 0 or len(touch.captured) != len(CAPTURES):
        raise ValueError(f"Touch/LCD proof incomplete: {failures}, {touch.touch_reads} touch reads, {touch.captured}")


def verify_frames(directory):
    images = {}
    checksums = {}
    for _, name in CAPTURES:
        path = directory / (name + ".png")
        with Image.open(path) as im:
            if im.size != (410, 502):
                raise ValueError(f"{name} is not a 410x502 frame")
            images[name] = im.copy()
        checksums[path.name] = sha(path)
    def equal(a, b):
        return ImageChops.difference(images[a], images[b]).getbbox() is None
    if not equal("music-offline", "music-after-offline-hold"):
        raise ValueError("Offline Music changed after holding its right transport key")
    if any(equal(a, b) for a, b in (("field-lock", "music-offline"), ("music-offline", "pack"), ("pack", "audio"))):
        raise ValueError("Watch did not visibly navigate between distinct screens")
    return checksums


def run(args):
    if not (args.cosim_tools / "cosim_tcp" / "device.py").is_file():
        raise ValueError("--cosim-tools must point to the matching esp-emu source tools folder")
    directory = args.out.resolve()
    directory.mkdir(exist_ok=False, parents=True)
    image = directory / "offline-flash.bin"
    report = compose(args.build, args.sdkconfig, image)
    with socket.socket() as temp:
        temp.bind(("127.0.0.1", 0))
        port = temp.getsockname()[1]
    child = [sys.executable, str(Path(__file__).resolve()), "--_panel",
             str(args.cosim_tools.resolve()), str(directory), str(port)]
    emu = [str(args.esp_emu.resolve()), "--chip", "esp32s3", "--firmware", str(image),
           "--psram-size", "8M", "--cosim-tcp", f"127.0.0.1:{port}", "--console", "auto"]
    with (directory / "panel.log").open("w") as panel_log, (directory / "serial.log").open("w") as serial:
        panel = subprocess.Popen(child, stdout=panel_log, stderr=subprocess.STDOUT)
        try:
            try:
                result = subprocess.run(emu, stdout=serial, stderr=subprocess.STDOUT,
                                        timeout=args.seconds, check=False)
            except subprocess.TimeoutExpired:
                result = None
            if result is not None:
                raise ValueError(f"Emulator stopped unexpectedly ({result.returncode})")
            if panel.wait(timeout=10):
                raise ValueError("Co-simulation failed; inspect panel.log")
        finally:
            if panel.poll() is None:
                panel.kill()
                panel.wait()
    serial_log = (directory / "serial.log").read_text(errors="replace")
    if "Returned from app_main" not in serial_log or any(
            token in serial_log.lower() for token in ("guru meditation", "abort()", "error was captured")):
        raise ValueError("Watch did not complete boot without a panic; inspect serial.log")
    report["screenshots_sha256"] = verify_frames(directory)
    (directory / "proof.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


def main():
    if len(sys.argv) == 5 and sys.argv[1] == "--_panel":
        panel_child(Path(sys.argv[2]), Path(sys.argv[3]), int(sys.argv[4]))
        return
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("build", "sdkconfig", "esp-emu", "cosim-tools", "out"):
        parser.add_argument("--" + name, type=Path, required=True)
    parser.add_argument("--seconds", type=int, default=65, help="wall-clock limit for the emulator (default: 65)")
    args = parser.parse_args()
    if not 45 <= args.seconds <= 180:
        parser.error("--seconds must be between 45 and 180")
    try:
        run(args)
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as error:
        parser.exit(1, f"Proof not complete: {error}\n")


if __name__ == "__main__":
    main()

