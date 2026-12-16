#!/usr/bin/env python3
"""Run the offline Chromium rehearsal against an actual compiled Parade fixture.

Usage: python simulator/test_workshop_rehearsal.py PATH/protonlink-layout-preview.json --chromium PATH/chromium
"""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietLocal(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(preview, chromium, screenshot):
    workbook = json.loads(preview.read_text())
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietLocal, directory=ROOT)) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            with sync_playwright() as p, p.chromium.launch(executable_path=chromium) as browser:
                page = browser.new_page(viewport={"width": 1440, "height": 1000})
                page.clock.install()
                external, errors = [], []
                page.on("pageerror", lambda err: errors.append(str(err)))

                def local_only(route):
                    if not route.request.url.startswith(origin + "/simulator/"):
                        external.append(route.request.url)
                        route.abort()
                    else:
                        route.continue_()

                page.route("http*://**/*", local_only)
                page.goto(origin + "/simulator/workshop.html")
                title = page.locator("#pageTitle")
                status = page.locator("#workshopStatus")
                watch = page.locator("#workshopWatch")
                chooser = page.locator("#compiledFile")
                expect(title).to_have_text("No layout loaded")
                chooser.set_input_files(preview)
                expect(page.get_by_role("dialog")).to_contain_text("Entry: Pack")
                expect(title).to_have_text("No layout loaded")
                page.get_by_role("button", name="Open offline preview").click()
                expect(title).to_have_text("Field Lock")
                unlock = page.get_by_role("button", name="Hold 2 seconds to unlock")
                unlock.press("Enter")
                expect(title).to_have_text("Field Lock")
                unlock.focus()
                page.keyboard.down("Space")
                expect(title).to_have_text("Pack")
                page.keyboard.up("Space")
                watch.locator('[data-layer="fixture_open_parade"]').click()
                expect(title).to_have_text("Parade")

                vent = watch.locator('[data-layer="fixture_vent"]')
                gen1 = watch.locator('[data-layer="fixture_gen_i"]')
                gen2 = watch.locator('[data-layer="fixture_gen_ii"]')
                expect(vent).to_have_attribute("aria-disabled", "true")
                vent.press("Enter")
                expect(status).to_contain_text("No fresh simulated equipment status")
                expect(gen1).to_have_count(0)
                expect(gen2).to_have_count(0)
                page.select_option("#sampleRig", "gpstar-ii")
                expect(gen2).to_have_count(0)
                page.select_option("#statusSample", "standby")
                expect(gen2).to_have_text("5.14 V")
                expect(gen1).to_have_count(0)
                expect(vent).to_have_attribute("aria-disabled", "true")
                vent.press("Enter")
                expect(status).to_contain_text("Pack must be on to vent")
                page.select_option("#sampleRig", "gpstar-i")
                expect(gen1).to_be_visible()
                expect(gen2).to_have_count(0)
                page.select_option("#sampleRig", "unknown")
                expect(gen1).to_have_count(0)
                expect(gen2).to_have_count(0)
                page.select_option("#sampleRig", "gpstar-ii")
                page.select_option("#statusSample", "active")
                expect(vent).to_have_attribute("aria-disabled", "false")
                page.uncheck("#sampleSupport")
                expect(vent).to_have_attribute("aria-disabled", "true")
                page.check("#sampleSupport")
                expect(vent).to_have_attribute("aria-disabled", "false")
                vent.press("Enter")
                assert "Simulated: Vent" not in status.inner_text()
                # A hold started on fresh status must be discarded on disconnect.
                # Restore the same rig while Space is still down: neither the old
                # deadline nor key release should execute the old action.
                vent.focus()
                page.keyboard.down("Space")
                try:
                    expect(vent).to_have_attribute("data-holding", "true")
                    page.select_option("#statusSample", "offline")
                    expect(vent).to_have_attribute("aria-disabled", "true")
                    expect(gen2).to_have_count(0)
                    page.select_option("#statusSample", "active")
                    expect(vent).to_have_attribute("aria-disabled", "false")
                    expect(gen2).to_be_visible()
                    page.clock.run_for(1250)
                    expect(status).to_have_text("Using fresh simulated equipment status.")
                finally:
                    page.keyboard.up("Space")
                expect(status).to_have_text("Using fresh simulated equipment status.")
                bounds, hit = watch.bounding_box(), vent.bounding_box()
                assert round(bounds["width"]) == 410 and round(bounds["height"]) == 502
                assert abs(hit["x"] - bounds["x"] - 100) < .1
                assert abs(hit["width"] - 210) < .1
                page.check("#showTouches")
                if screenshot:
                    watch.screenshot(path=screenshot)
                # x=300 is inside the compiled touch rectangle but beyond the
                # visual button ending at x=278.
                page.mouse.move(bounds["x"] + 300, bounds["y"] + 249)
                page.mouse.down()
                try:
                    expect(status).to_contain_text("Simulated: Vent pack. No equipment traffic.")
                finally:
                    page.mouse.up()
                expect(vent).to_have_attribute("aria-disabled", "true")
                watch.locator('[data-layer="fixture_return_pack"]').click()
                expect(title).to_have_text("Pack")
                watch.get_by_role("button", name="More").click()
                expect(title).to_have_text("Stock More")
                watch.get_by_role("button", name="Return to authored screen").click()
                expect(title).to_have_text("Pack")

                workbook["pages"][0]["image"] = "https://example.invalid/remote.png"
                chooser.set_input_files({"name": "invalid.json", "mimeType": "application/json",
                                         "buffer": json.dumps(workbook).encode()})
                expect(status).to_contain_text("Previous preview kept")
                expect(title).to_have_text("Pack")
                assert not external, external
                assert not errors, errors
        finally:
            server.shutdown()
            worker.join()
    print("Workshop rehearsal passed in Chromium: 410×502, navigation, typed hold, capability and generation gates, interrupted hold canceled on reconnect, no external traffic.")


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("preview", type=Path)
    p.add_argument("--chromium")
    p.add_argument("--screenshot")
    args = p.parse_args()
    verify(args.preview, args.chromium, args.screenshot)
