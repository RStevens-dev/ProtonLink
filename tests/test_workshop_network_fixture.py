"""Validate the loopback rig and that early/replayed requests fail the proof."""
import http.client
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from test_workshop_network import FakeRig, fake_handler


class WorkshopNetworkFixtureTest(unittest.TestCase):
    def setUp(self):
        self.rig = FakeRig()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), fake_handler(self.rig))
        self.worker = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01})
        self.worker.start()
        self.addCleanup(self.worker.join)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, second, method, path):
        self.rig.tick(second)
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=2)
        try:
            conn.request(method, path)
            response = conn.getresponse()
            response.read()
            return response.status
        finally:
            conn.close()

    def record_valid_rehearsal(self):
        self.assertEqual(self.request(0, "GET", "/status"), 200)
        self.assertEqual(self.request(13.3, "GET", "/status"), 503)
        self.assertEqual(self.request(15.3, "GET", "/status"), 200)
        with self.assertRaises(http.client.RemoteDisconnected):
            self.request(24.2, "PUT", "/pack/vent")
        self.assertEqual(self.request(25, "GET", "/status"), 503)
        self.assertEqual(self.request(29, "GET", "/status"), 200)
        self.assertEqual(self.request(33.2, "PUT", "/pack/vent"), 200)

    def test_proof_records_only_two_deliberate_windows(self):
        self.record_valid_rehearsal()
        self.assertEqual([r["acknowledged"] for r in self.rig.proof()["requests"]], [False, True])

    def test_proof_fails_if_a_request_is_replayed_after_recovery(self):
        self.record_valid_rehearsal()
        self.assertEqual(self.request(35.3, "PUT", "/pack/vent"), 200)
        with self.assertRaises(AssertionError):
            self.rig.proof()


if __name__ == "__main__":
    unittest.main()
