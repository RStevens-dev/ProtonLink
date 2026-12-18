#!/usr/bin/env python3
"""Exercise the authored prop button against a loopback-only HTTP fixture."""
import argparse
import json
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import socket
import subprocess
import sys
import tempfile
import threading
import time

from verify_release import PARTITION_RECORD

SSID = "ProtonLink-Workshop-Test"
PASSWORD = "synthetic-fixture-only"
NETWORK = "user,net=10.0.2.0/24"
GATEWAY = "10.0.2.1"
STATUS = (Path(__file__).resolve().parents[1] / "tests/fixtures/gpstar-v6.2.2-status.json").read_bytes()
TOUCH = [
    (2, 5, 205, 205),       # unlock after receiving the first fake status
    (7, 7.6, 205, 149),    # open the authored Parade page
    (10, 10.3, 105, 218),  # short press: never dispatches
    (13, 20, 105, 218),    # same hold spans HTTP status failure and recovery
    (23, 26, 105, 218),    # new deliberate hold; fixture drops its acknowledgment
    (32, 34, 105, 218),    # another deliberate hold after status recovery
]
SHOTS = [(11, "network-parade"), (21, "network-after-recovery"), (37, "network-finished")]
WINDOWS = [(23, 26), (32, 35)]


class FakeRig:
    def __init__(self):
        self.lock = threading.Lock()
        self.origin = self.now = None
        self.requests = []
        self.success_before_gap = self.failed_polls = self.success_after_gap = 0
        self.success_after_dispatch = 0

    def tick(self, timestamp):
        with self.lock:
            self.now = timestamp
            if self.origin is None:
                return -1
            return timestamp - self.origin

    def status(self):
        with self.lock:
            if self.now is None:
                return 503
            if self.origin is None:
                self.origin = self.now
            sec = self.now - self.origin
            if 13.2 <= sec < 15.1:
                self.failed_polls += 1
                return 503
            if self.requests and 24 <= sec < 25.6:
                return 503
            if sec < 13:
                self.success_before_gap += 1
            if 15.1 <= sec < 20:
                self.success_after_gap += 1
            if self.requests and 25.6 <= sec < 32:
                self.success_after_dispatch += 1
            return 200

    def command(self, path):
        with self.lock:
            sec = self.now - self.origin if self.origin is not None else -1
            self.requests.append({"path": path, "second": round(sec, 3), "acknowledged": bool(self.requests)})
            return self.requests[-1]["acknowledged"]

    def proof(self):
        with self.lock:
            assert self.success_before_gap, "No fresh initial status"
            assert self.failed_polls and self.success_after_gap, "Status did not fail and recover while the first hold was still down"
            assert self.success_after_dispatch, "No status recovered after the unacknowledged request"
            assert [r["path"] for r in self.requests] == ["/pack/vent", "/pack/vent"], self.requests
            assert all(a <= r["second"] < b for r, (a, b) in zip(self.requests, WINDOWS)), self.requests
            assert [r["acknowledged"] for r in self.requests] == [False, True], self.requests
            return {"scope": "emulated watch with a loopback prop fixture; not physical or radio verification",
                    "failed_status_polls_during_hold": self.failed_polls,
                    "recovered_status_polls_during_hold": self.success_after_gap,
                    "status_after_unacknowledged_request": self.success_after_dispatch,
                    "requests": self.requests}


def fake_handler(rig):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, _fmt, *_args):
            pass

        def reply(self, status, payload=b"{}"):
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            if self.path == "/status":
                code = rig.status()
                self.reply(code, STATUS if code == 200 else b"{}")
            else:
                self.reply(404)

        def do_PUT(self):
            if not rig.command(self.path):
                self.close_connection = True
                return
            self.reply(200 if self.path == "/pack/vent" else 404)
    return Handler


def seed(workshop, temp, generator, port):
    from test_workshop_watch import assemble

    # The immutable Workshop ZIP is verified/assembled normally. The test
    # settings exist only in a separate disposable flash image.
    image = temp / "flash.bin"
    assemble(workshop, image)
    nvs_offset, nvs_size = 0x9000, 0x40000
    profile = temp / "connection.bin"
    profile.write_bytes(SSID.encode().ljust(33, b"\0") + PASSWORD.encode().ljust(64, b"\0")
                        + f"http://{GATEWAY}:{port}/status".encode().ljust(256, b"\0"))
    csv = temp / "nvs.csv"
    csv.write_text("key,type,encoding,value\npl_link,namespace,,\nsettings_v1,file,binary," + str(profile) + "\n")
    nvs = temp / "nvs.bin"
    subprocess.run([sys.executable, str(generator), "generate", str(csv), str(nvs), hex(nvs_size)], check=True)
    patched = nvs.read_bytes()
    with image.open("r+b") as flash:
        flash.seek(0x8000)
        table = flash.read(0x1000)
        expected = (1, 2, nvs_offset, nvs_size)
        records = [PARTITION_RECORD.unpack_from(table, offset) for offset in range(0, len(table), PARTITION_RECORD.size)]
        assert any(magic == 0x50AA and (kind, subtype, address, length) == expected
                   and label.rstrip(b"\0") == b"nvs" and flags == 0
                   for magic, kind, subtype, address, length, label, flags in records), "Unexpected NVS partition"
        flash.seek(nvs_offset)
        assert len(patched) == nvs_size and flash.read(nvs_size) == b"\xff" * nvs_size, "NVS area is not empty"
        flash.seek(nvs_offset)
        flash.write(patched)
    return image


def run(args):
    from PIL import Image
    from test_workshop_watch import BADGE, cosim, distance, verify_manifest

    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise ValueError("Use an empty directory for network rehearsal proof.")
    verify_manifest(args.build)
    rig = FakeRig()
    with ThreadingHTTPServer(("127.0.0.1", 0), fake_handler(rig)) as server, tempfile.TemporaryDirectory() as tmp:
        image = seed(args.build, Path(tmp), args.nvs_generator, server.server_port)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            coport = sock.getsockname()[1]
        http_thread = threading.Thread(target=server.serve_forever, daemon=True)
        http_thread.start()
        sys.path.insert(0, str(args.cosim_tools.resolve()))
        with (out / "network-serial.log").open("wb") as uart:
            proc = subprocess.Popen([str(args.emulator.resolve()), "--chip", "esp32s3", "--firmware", str(image),
                "--psram-size", "8M", "--i2c-dev", "1:0x38,fill=0", "--cosim-tcp", f"127.0.0.1:{coport}",
                "--console", "auto", "--net", NETWORK, "--wifi-ssid", SSID, "--wifi-password", PASSWORD],
                stdout=uart, stderr=subprocess.STDOUT)
            thread = threading.Thread(target=cosim, args=(out, coport, TOUCH, SHOTS, rig.tick), daemon=True)
            try:
                deadline = time.monotonic() + 125
                serial = out / "network-serial.log"
                while f"listening on 127.0.0.1:{coport}" not in serial.read_text(errors="replace"):
                    assert proc.poll() is None and time.monotonic() < deadline, "Emulator did not start"
                    time.sleep(.05)
                thread.start()
                while not (out / "network-finished.png").is_file():
                    assert thread.is_alive() and proc.poll() is None and time.monotonic() < deadline, "Network rehearsal did not finish"
                    time.sleep(.1)
                time.sleep(.1)
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    try:
                        proc.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
                server.shutdown()
        log = serial.read_text(errors="replace")
        assert "Equipment telemetry restored" in log, "Watch never logged a status recovery"
        assert "Guru Meditation" not in log and "abort()" not in log
        with Image.open(out / "network-parade.png") as parade, Image.open(args.build / "page-01.png") as reference:
            assert parade.size == (410, 502)
            assert distance(parade.convert("RGB"), reference.convert("RGB"), BADGE) < 7, "Authored page was not visible"
        proof = rig.proof()
        (out / "network-proof.json").write_text(json.dumps(proof, indent=2) + "\n")
        print(json.dumps(proof))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("build", "out", "emulator", "cosim-tools", "nvs-generator"):
        parser.add_argument("--" + name, type=Path, required=True)
    run(parser.parse_args())
