#!/usr/bin/env python3
"""Exercise the offline editor in Chromium, with no GPStar transport."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import base64
import io
import random
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import os
from pathlib import Path
from threading import Thread
import unittest

from PIL import Image
from native_button_profile import ACTIONS, KNOWN_SLOTS
from playwright.sync_api import expect, sync_playwright


EDITOR = Path(__file__).with_name("index.html").resolve().as_uri()



@contextmanager
def serve_simulator():
    root = Path(__file__).resolve().parents[2]

    class SilentServer(SimpleHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass

    handler = partial(SilentServer, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/simulator/"
        finally:
            server.shutdown()
            thread.join()


class ButtonCustomizationTests(unittest.TestCase):
    def test_button_art_and_action_round_trip_without_moving_slot_or_using_network(self):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1440, "height": 950})
            http = []
            page.on("request", lambda request: http.append(request.url)
                    if request.url.startswith(("http:", "https:")) else None)
            page.route("http*://**", lambda route: route.abort())
            page.goto(EDITOR)
            page.get_by_role("button", name="Music", exact=True).first.click()
            button = page.locator("#layers").get_by_role("button", name="Next track", exact=True)
            button.click()
            selected = page.locator("#watch .el.selected")
            element_id = selected.get_attribute("data-id")
            slot = page.locator(f'#watch [data-id="{element_id}"]')
            geometry = "(n) => [n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight]"
            bounds = slot.evaluate(geometry)
            action = page.get_by_label("GPStar action (editor preview)")
            action.select_option("vent")
            expect(page.locator("#inspector")).to_contain_text("Hold 1000 ms")

            png = io.BytesIO()
            Image.new("RGBA", (18, 37), (255, 0, 180, 127)).save(png, format="PNG")
            page.get_by_label("Button image", exact=True).set_input_files(
                {"name": "spark.png", "mimeType": "image/png", "buffer": png.getvalue()})
            expect(slot.locator("img")).to_be_visible()
            expect(slot.locator("img")).to_have_css("object-fit", "contain")
            self.assertEqual(slot.evaluate(geometry), bounds)
            self.assertEqual(slot.locator("img").evaluate(
                "img => [img.naturalWidth, img.naturalHeight]"), [18, 37])

            page.get_by_label("Button image fit").select_option("cover")
            expect(page.get_by_label("Button image fit")).to_be_focused()
            with page.expect_download() as png_download:
                page.get_by_role("button",name="Download button PNG").click()
            self.assertEqual(png_download.value.suggested_filename,"protonlink-music-next.png")
            with Image.open(png_download.value.path()) as recovered_image:
                self.assertEqual(recovered_image.size, (18,37))
                self.assertEqual(recovered_image.mode, "RGBA")
                self.assertEqual(recovered_image.getpixel((7,7))[3],127)
            expect(slot.locator("img")).to_have_css("object-fit", "cover")
            self.assertEqual(slot.evaluate(geometry), bounds)
            page.get_by_role("button", name="Restore this button to original").click()
            expect(action).to_have_value("")
            expect(page.get_by_role("status")).to_contain_text("Original artwork and action restored")
            expect(page.get_by_label("Button image fit")).to_have_count(0)
            page.locator("#undo").click()
            button.click()
            expect(action).to_have_value("vent")
            expect(slot.locator("img")).to_have_css("object-fit", "cover")

            with page.expect_download() as saved:
                page.get_by_role("button", name="Save project", exact=True).click()
            saved_path = Path(saved.value.path())
            data = json.loads(saved_path.read_text())
            original = next(e for s in data["screens"] for e in s["els"] if e["id"] == element_id)
            self.assertEqual(original["action"], "next")
            self.assertEqual(original["buttonCommand"], "vent")
            self.assertEqual(original["buttonPictureFit"], "cover")
            self.assertTrue(original["buttonPicture"].startswith("data:image/png;base64,"))

            page.reload()
            page.locator("#file").set_input_files(saved_path)
            expect(page.get_by_role("status")).to_have_text("Project loaded.")
            page.get_by_role("button", name="Music", exact=True).first.click()
            button.click()
            expect(action).to_have_value("vent")
            expect(slot.locator("img")).to_have_css("object-fit", "cover")
            self.assertEqual(slot.evaluate(geometry), bounds)

            page.get_by_role("button", name="Preview", exact=False).first.click()
            slot.click(delay=100)
            expect(page.get_by_role("status")).not_to_contain_text("SIMULATION: vent")
            slot.click(delay=1100)
            expect(page.get_by_role("status")).to_have_text("SIMULATION: vent — no command sent")
            self.assertEqual(http, [])


    def test_exported_profile_controls_simulator_without_live_transport(self):
        with sync_playwright() as playwright, serve_simulator() as url:
            browser = playwright.chromium.launch()
            editor = browser.new_page(viewport={"width": 1440, "height": 950})
            editor.goto(EDITOR)
            editor.get_by_role("button", name="Music", exact=True).first.click()
            editor.locator("#layers").get_by_role("button", name="Next track", exact=True).click()
            editor.get_by_label("GPStar action (editor preview)").select_option("start")
            png = io.BytesIO()
            Image.new("RGBA", (22, 17), (249, 34, 189, 210)).save(png, format="PNG")
            editor.get_by_label("Button image", exact=True).set_input_files(
                {"name": "start.png", "mimeType": "image/png", "buffer": png.getvalue()})

            editor.get_by_label("Button image fit").select_option("cover")
            with editor.expect_download() as saved:
                editor.get_by_role("button", name="Export simulator buttons").click()
            path = Path(saved.value.path())
            direct = json.loads(path.read_text())
            self.assertEqual(direct["format"], "protonlink-button-profile")
            self.assertEqual(direct["buttons"][0]["slot"], "music.next")
            self.assertEqual(direct["buttons"][0]["fit"], "cover")
            self.assertNotIn("rect", direct["buttons"][0])

            editor.get_by_role("button", name="Customize Music Stop slot").click()
            editor.get_by_label("GPStar action (editor preview)").select_option("shuffle_toggle")
            expect(editor.locator("#watch .el.selected")).to_have_attribute("data-id","fixed-music-stop")
            expect(editor.locator("#inspector")).to_contain_text("Fixed 65 × 70 Music Stop slot")
            editor.locator("#layers").get_by_role("button",name="Previous track",exact=True).click()
            editor.get_by_label("GPStar action (editor preview)").select_option("volume_master_up")
            editor.get_by_role("button",name="Customize Music Mute slot").click()
            editor.get_by_label("Search GPStar actions").fill("next track")
            menu=editor.get_by_label("GPStar action (editor preview)")
            expect(menu.locator("option")).to_have_count(2)
            menu.select_option("next")
            expect(menu).to_be_focused()
            expect(editor.get_by_label("Search GPStar actions")).to_have_value("next track")
            expect(editor.locator("#inspector")).to_contain_text("Fixed 108 × 50 Music Mute slot")
            editor.locator("#layers").get_by_role("button",name="Play / pause",exact=True).click()
            editor.get_by_label("GPStar action (editor preview)").select_option("sound_theme_1989")
            expect(editor.locator("#inspector")).to_contain_text("Pack and wand both off and idle")
            editor.get_by_role("button",name="Customize Music Repeat slot").click()
            editor.get_by_label("GPStar action (editor preview)").select_option("sound_theme_2024")
            with editor.expect_download() as saved:
                editor.get_by_role("button", name="Save workshop bundle").click()
            bundle_path = Path(saved.value.path())
            bundle = json.loads(bundle_path.read_text())
            self.assertEqual(bundle["format"], "protonlink-workshop")
            self.assertEqual(bundle["project"]["width"], 410)
            profile = {entry["slot"]: entry for entry in bundle["buttonProfile"]["buttons"]}
            self.assertEqual(profile["music.music_stop"]["action"], "shuffle_toggle")
            self.assertEqual(profile["music.next"], direct["buttons"][0])
            self.assertEqual(profile["music.previous"]["action"],"volume_master_up")
            self.assertEqual(profile["music.mute"]["action"],"next")
            self.assertEqual(profile["music.play_pause"]["action"],"sound_theme_1989")
            editor.reload()
            editor.locator("#file").set_input_files(bundle_path)
            expect(editor.get_by_role("status")).to_have_text("Workshop bundle loaded.")
            editor.get_by_role("button", name="Music", exact=True).first.click()
            editor.get_by_role("button", name="Customize Music Stop slot").click()
            expect(editor.get_by_label("GPStar action (editor preview)")).to_have_value("shuffle_toggle")
            editor.get_by_role("button", name="Audio", exact=True).first.click()
            editor.get_by_role("button", name="Review buttons").click()
            editor.get_by_role("dialog", name="Button review").get_by_role("button",name="music.music_stop",exact=False).click()
            expect(editor.locator("#watch .el.selected")).to_have_attribute("data-id","fixed-music-stop")
            expect(editor.get_by_label("GPStar action (editor preview)")).to_be_focused()
            profile["music.music_stop"]["action"]="vent"
            editor.locator("#file").set_input_files({
                "name": "bad-workshop.json", "mimeType": "application/json",
                "buffer": json.dumps(bundle).encode()})
            expect(editor.get_by_role("status")).to_contain_text("source and button profile do not match")

            sim = browser.new_page(viewport={"width": 1440, "height": 950})
            bridge = []
            sim.route("**/bridge/**", lambda r: (bridge.append(r.request.url), r.abort()))
            sim.goto(url)
            watch = sim.locator("#watch")
            unlock = sim.locator("#approvedUnlock")
            unlock.click(delay=2100)
            original = watch.locator('[data-act="next"]')
            expect(original).to_be_visible()
            def position_within_watch(control):
                box, frame = control.bounding_box(), watch.bounding_box()
                return (box["x"] - frame["x"], box["y"] - frame["y"], box["width"], box["height"])
            old_box = position_within_watch(original)
            sim.locator("#simButtonProfile").set_input_files(bundle_path)
            expect(sim.locator("#simButtonProfileStatus")).to_contain_text("loaded")
            expect(unlock).to_be_visible()
            expect(watch.locator('[data-button-slot="music.next"]')).to_have_count(0)

            unlock.click(delay=2100)
            mapped = watch.locator('[data-button-slot="music.next"]')
            expect(mapped).to_be_visible()
            expect(mapped.locator("img")).to_have_css("object-fit", "cover")
            self.assertEqual(position_within_watch(mapped), old_box)
            expect(mapped).to_have_accessible_name("Hold to Start pack")
            shuffle=watch.locator('[data-button-slot="music.music_stop"]')
            expect(shuffle).to_have_accessible_name("Toggle shuffle")
            shuffle.click()
            expect(watch.locator('[data-act="shuffle"]')).to_have_text("SHUFFLE ON")
            volume=watch.locator('[data-button-slot="music.previous"]')
            expect(volume).to_have_accessible_name("Raise master volume")
            volume.click()
            expect(sim.locator("#json")).to_contain_text('"volMaster": 80')
            mute=watch.locator('[data-button-slot="music.mute"]')
            expect(mute).to_have_accessible_name("Next track")
            mute.click()
            expect(sim.locator("#json")).to_contain_text('"musicCurrent": 502')
            expect(watch.locator('[data-act="mute"]')).to_have_count(0)
            sounds=watch.locator('[data-button-slot="music.play_pause"]')
            expect(sounds).to_have_accessible_name("Set pack era to 1989")
            expect(sounds).to_have_attribute("title","Unsupported by this equipment profile")
            sim.get_by_role("button",name="Show developer tools").click()
            sim.get_by_role("button",name="Faults",exact=True).click()
            sim.locator("#profile").select_option("mock")
            sim.locator("#poll").evaluate("button => button.click()")
            expect(sounds).to_be_enabled()
            sounds.click()
            expect(sim.locator("#json")).to_contain_text('"themeID": 3')
            expect(sounds).to_be_disabled()
            expect(sounds).to_have_attribute("title","That pack era is already selected")
            pack = sim.locator('#physical button[data-physical="power"]')
            expect(pack).to_have_text("PACK · OFF")
            def begin_hold():
                # Refresh virtual status so this tests the hold, not a stale
                # telemetry boundary reached on a slower runner.
                sim.locator("#poll").evaluate("button => button.click()")
                expect(watch).to_have_attribute("data-fresh", "live")
                mapped.hover()
                box = mapped.bounding_box()
                sim.mouse.down()
                expect(mapped).to_have_class(re.compile(r"\bholding\b"))
                return box

            begin_hold()
            sim.wait_for_timeout(100)
            sim.mouse.up()
            expect(pack).to_have_text("PACK · OFF")

            box = begin_hold()
            sim.mouse.move(box["x"] + box["width"]/2 + 35, box["y"] + box["height"]/2)
            expect(mapped).not_to_have_class(re.compile(r"\bholding\b"))
            sim.wait_for_timeout(1100)
            sim.mouse.up()
            expect(pack).to_have_text("PACK · OFF")

            begin_hold()
            # Let Chromium finish the guarded action while still pressed;
            # do not race a pointerup against the browser's timer.
            expect(pack).to_have_text("PACK · ON")
            sim.mouse.up()
            expect(sounds).to_be_disabled()
            alternate=watch.locator('[data-button-slot="music.repeat"]')
            expect(alternate).to_be_disabled()
            expect(alternate).to_have_attribute("title","Turn pack and wand off before changing year")
            expect(sim.locator("#json")).to_contain_text('"themeID": 3')
            expect(mapped).to_be_disabled()
            expect(watch.locator('[data-act="next"]')).to_have_count(0)

            sim.locator('[data-tab="connection"]').click()
            sim.locator("#connectReal").click()
            expect(sim.locator("#liveMessage")).to_contain_text("Clear the offline button profile")
            self.assertEqual(bridge, [])

            sim.locator("#clearButtonProfile").click()
            expect(unlock).to_be_visible()
            unlock.click(delay=2100)
            expect(original).to_be_visible()
            self.assertEqual(position_within_watch(original), old_box)


    def test_preview_states_and_review_keep_watch_geometry(self):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1440, "height": 950})
            traffic = []
            page.route("http*://**", lambda route: (traffic.append(route.request.url), route.abort()))
            page.goto(EDITOR)
            page.locator("#layers").get_by_role("button", name="Start", exact=True).click()
            selected = page.locator("#watch .el.selected")
            slot = page.locator(f'#watch [data-id="{selected.get_attribute("data-id")}"]')
            geometry = "(button) => [button.offsetLeft,button.offsetTop,button.offsetWidth,button.offsetHeight]"
            original = slot.evaluate(geometry)
            page.get_by_label("GPStar action (editor preview)").select_option("vent")
            page.get_by_role("button", name="Review buttons").click()
            dialog = page.get_by_role("dialog", name="Button review")
            expect(dialog).to_contain_text("1 fixed button customized")
            expect(dialog).to_contain_text("pack.start · Vent pack · Hold 1000 ms · Stock artwork")
            expect(dialog).to_contain_text("Check that the action label is easy to read")
            page.get_by_role("button", name="Close review").click()
            page.get_by_role("button",name="Music",exact=True).first.click()
            page.get_by_role("button", name="Review buttons").click()
            dialog.get_by_role("button",name="pack.start",exact=False).click()
            expect(dialog).not_to_be_visible()
            expect(page.locator("#screenTitle")).to_have_text("Pack")
            expect(selected).to_have_attribute("data-id",slot.get_attribute("data-id"))
            expect(page.get_by_label("GPStar action (editor preview)")).to_be_focused()
            page.locator("#preview").click()
            state = page.get_by_label("Preview state")
            expect(slot.locator('.review-action-caption')).to_have_text('Hold · Vent pack')
            for value, explanation in (
                ("locked", "Field Lock is on"),
                ("offline", "No fresh equipment status"),
                ("busy", "A command is pending"),
            ):
                state.select_option(value)
                expect(slot).to_have_attribute("aria-disabled","true")
                if value=='offline':
                    expect(page.locator('#watch .review-sample-link')).to_have_text('NO LINK  |  SIM BAT 78%')
                self.assertEqual(slot.evaluate(geometry),original)
                slot.click(force=True, delay=125)
                expect(page.get_by_role("status")).to_contain_text(explanation)
                expect(page.get_by_role("status")).not_to_contain_text("SIMULATION: vent")
            readout = page.locator("#watch .review-sample-status")
            state.select_option("long")
            expect(readout).to_contain_text("WAITING FOR LIVE EQUIPMENT STATUS")
            self.assertEqual(slot.evaluate(geometry),original)
            state.select_option("ready")
            expect(readout).to_have_count(0)
            expect(slot).to_have_attribute("aria-disabled","false")
            slot.hover()
            page.mouse.down()
            expect(page.get_by_role("status")).to_contain_text("SIMULATION: vent")
            page.mouse.up()
            self.assertEqual(traffic, [])


    def test_recovery_copy_survives_reload_and_confirms_replacement(self):
        with sync_playwright() as playwright:
            page = playwright.chromium.launch().new_page(viewport={"width": 1440, "height": 950})
            page.goto(EDITOR)
            page.get_by_role("button", name="Resume recovery copy").click()
            expect(page.get_by_role("status")).to_have_text("No recovery copy found in this browser.")
            def start_button():
                page.locator("#layers").get_by_role("button", name="Start", exact=True).click()
                return page.get_by_label("GPStar action (editor preview)")
            start_button().select_option("vent")
            page.get_by_role("button", name="Keep recovery copy").click()
            expect(page.get_by_role("status")).to_contain_text("Recovery copy saved in this browser")
            start_button().select_option("stop")
            page.once("dialog", lambda dialog: dialog.dismiss())
            page.get_by_role("button", name="Keep recovery copy").click()
            expect(page.get_by_role("status")).to_have_text("Recovery copy unchanged.")
            page.reload()
            page.once("dialog", lambda dialog: dialog.accept())
            page.get_by_role("button", name="Resume recovery copy").click()
            expect(page.get_by_role("status")).to_have_text("Recovery copy opened.")
            expect(start_button()).to_have_value("vent")
            page.evaluate("""() => Object.defineProperty(window,'localStorage',{get(){
                throw Error('Storage disabled for test');
            }})""")
            page.get_by_role("button", name="Keep recovery copy").click()
            expect(page.get_by_role("status")).to_contain_text("Use Save workshop bundle")
            expect(start_button()).to_have_value("vent")


    def test_narrow_editor_fits_watch_and_drags_in_logical_pixels(self):
        with sync_playwright() as playwright:
            page=playwright.chromium.launch().new_page(viewport={"width":390,"height":850})
            page.goto(EDITOR)
            watch=page.locator("#watch")
            width=watch.bounding_box()["width"]
            self.assertLess(width,390)
            self.assertEqual(watch.evaluate("(node) => [node.offsetWidth,node.offsetHeight]"),[410,502])
            page.locator("#add").get_by_role("button",name="+ button",exact=True).click()
            widget=watch.locator(".el.selected")
            expect(widget).to_have_css("left","100px")
            widget.scroll_into_view_if_needed()
            box=widget.bounding_box()
            x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+20*width/410,y,steps=4)
            page.mouse.up()
            expect(widget).to_have_css("left","120px")
            page.get_by_role("button", name="Actual size", exact=True).click()
            self.assertAlmostEqual(watch.bounding_box()["width"],410,delta=1)
            page.get_by_role("button", name="Fit canvas", exact=True).click()
            self.assertLess(watch.bounding_box()["width"],390)


    def test_ordinary_theme_mode_protects_native_control_coordinates(self):
        with sync_playwright() as playwright:
            page=playwright.chromium.launch().new_page(viewport={"width":1440,"height":950})
            page.goto(EDITOR)
            page.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            node=page.locator("#watch .el.selected")
            node.scroll_into_view_if_needed()
            geometry="(button)=>[button.offsetLeft,button.offsetTop,button.offsetWidth,button.offsetHeight]"
            initial=node.evaluate(geometry)
            expect(page.locator("#inspector")).to_contain_text("fixed geometry")
            expect(page.locator("#inspector input[type=number]:disabled")).to_have_count(4)
            box=node.bounding_box()
            x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
            page.mouse.move(x,y)
            page.mouse.down()
            page.mouse.move(x+42,y+32,steps=4)
            page.mouse.up()
            page.keyboard.press("ArrowRight")
            page.keyboard.press("Delete")
            self.assertEqual(node.evaluate(geometry),initial)
            page.get_by_label("GPStar action (editor preview)").select_option("volume_music_up")
            expect(page.get_by_label("GPStar action (editor preview)")).to_have_value("volume_music_up")
            tools=page.get_by_role("button",name="Advanced layout tools")
            tools.click()
            expect(tools).to_have_attribute("aria-pressed","true")
            expect(page.locator("#inspector input[type=number]:disabled")).to_have_count(0)
            tools.click()
            expect(page.locator("#inspector input[type=number]:disabled")).to_have_count(4)


    def test_layer_filter_finds_action_and_binding_without_hiding_canvas(self):
        with sync_playwright() as playwright:
            page=playwright.chromium.launch().new_page(viewport={"width":1440,"height":950})
            page.goto(EDITOR)
            search=page.get_by_label("Search layers")
            layers=page.locator("#layers button")
            canvas_count=page.locator("#watch .el").count()
            search.fill("pack.start")
            expect(layers).to_have_count(1)
            expect(layers).to_have_text("Start")
            layers.click()
            selected=page.locator("#watch .el.selected")
            selection=selected.get_attribute("data-id")
            search.fill("pack_status")
            expect(layers).to_have_count(1)
            expect(layers).to_contain_text("PACK ACTIVE")
            expect(selected).to_have_attribute("data-id",selection)
            search.fill("not present")
            expect(layers).to_have_count(0)
            expect(page.locator("#layerCount")).to_have_text("No layers match.")
            expect(page.locator("#watch .el")).to_have_count(canvas_count)
            search.press("Escape")
            expect(search).to_have_value("")
            self.assertGreater(layers.count(),1)
            page.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            page.get_by_label("GPStar action (editor preview)").select_option("vent")
            customized=page.get_by_label("Customized buttons only")
            customized.check()
            expect(layers).to_have_count(1)
            expect(layers).to_have_text("Start")
            expect(page.locator("#layerCount")).to_have_text("1 customized button")
            search.fill("not present")
            expect(page.locator("#layerCount")).to_have_text("No customized buttons match.")
            search.fill("pack.start")
            expect(layers).to_have_count(1)
            expect(page.locator("#watch .el")).to_have_count(canvas_count)
            customized.uncheck()
            page.locator("#screens").get_by_role("button",name="Audio",exact=True).click()
            expect(search).to_have_value("")
            self.assertGreater(layers.count(),1)

    def test_packaged_offline_editor_rethemes_and_reopens_a_single_file(self):
        with TemporaryDirectory() as folder, sync_playwright() as playwright:
            temp=Path(folder)
            output=temp/"ProtonLink-Visual-Editor.zip"
            tool=Path(__file__).with_name("build_editor_release.py").resolve()
            subprocess.run([sys.executable,str(tool),"--out",str(output)],check=True)
            with ZipFile(output) as zip_file:
                zip_file.extractall(temp/"editor")
            html=(temp/"editor"/"visual-editor.html").as_uri()
            page=playwright.chromium.launch().new_page(viewport={"width":1440,"height":950})
            traffic=[]
            page.route("http*://**",lambda route:(traffic.append(route.request.url),route.abort()))
            page.goto(html)
            preset=page.get_by_label("Artwork preset")
            expect(preset.locator("option")).to_have_count(4)
            page.get_by_role("button",name="Theme gallery").click()
            gallery=page.get_by_role("dialog",name="Theme gallery")
            expect(gallery.locator('[data-preview="ready"]')).to_have_count(4)
            gallery.get_by_role("button",name="Slimed Style").click()
            expect(gallery).to_be_hidden()
            expect(preset).to_have_value("slimed-style")
            expect(page.get_by_role("status")).to_contain_text("Artwork switched")
            page.get_by_label("Search layers").fill("pack.start")
            page.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            page.get_by_label("Search GPStar actions").fill("next track")
            action=page.get_by_label("GPStar action (editor preview)")
            action.select_option("next")
            with page.expect_download() as saved:
                page.get_by_role("button",name="Save workshop bundle").click()
            path=Path(saved.value.path())
            bundle=json.loads(path.read_text())
            self.assertTrue(bundle["project"]["themeArt"]["pack"].startswith("data:image/"))
            self.assertEqual(bundle["buttonProfile"]["buttons"],[{"slot":"pack.start","action":"next"}])
            page.reload()
            page.locator("#file").set_input_files(path)
            expect(page.get_by_role("status")).to_have_text("Workshop bundle loaded.")
            page.locator("#screens").get_by_role("button",name="Pack",exact=True).click()
            page.get_by_label("Search layers").fill("pack.start")
            page.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            expect(action).to_have_value("next")
            self.assertEqual(traffic,[])


    def test_actual_standalone_creator_template_keeps_neutral_art_and_slot_geometry(self):
        with TemporaryDirectory() as folder, sync_playwright() as playwright:
            temp=Path(folder)
            tool=Path(__file__).with_name("build_creator_template.py").resolve()
            args=[sys.executable,str(tool),"--out",str(temp/"build")]
            if os.environ.get("PROTONLINK_TEST_CHROMIUM"):
                args += ["--chromium",os.environ["PROTONLINK_TEST_CHROMIUM"]]
            result=subprocess.run(args,capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            output=temp/"build"/"ProtonLink-Theme-Template.zip"
            with ZipFile(output) as archive:
                manifest=json.loads(archive.read("manifest.json"))
                canonical=json.loads(archive.read("source/design.json"))
                self.assertIn("pack",manifest["guide_files"])
                archive.extractall(temp/"kit")
            page=playwright.chromium.launch().new_page(viewport={"width":1440,"height":950})
            traffic=[]
            page.route("http*://**",lambda route:(traffic.append(route.request.url),route.abort()))
            page.goto((temp/"kit"/"visual-editor.html").as_uri())
            expect(page.locator("#themeGalleryOpen")).to_be_hidden()
            expect(page.locator("#editor-theme option")).to_have_text("Creator Template")
            page.locator("#screens").get_by_role("button",name="Pack",exact=True).click()
            page.get_by_label("Search layers").fill("pack.start")
            page.locator("#layers button").click()
            page.get_by_label("GPStar action (editor preview)").select_option("volume_music_up")
            with page.expect_download() as saved:
                page.get_by_role("button",name="Save workshop bundle").click()
            bundle=json.loads(Path(saved.value.path()).read_text())
            self.assertEqual(bundle["project"]["themeArt"]["pack"],canonical["themeArt"]["pack"])
            original=next(e for s in canonical["screens"] if s["name"]=="Pack" for e in s["els"] if e.get("action")=="start")
            revised=next(e for s in bundle["project"]["screens"] if s["name"]=="Pack" for e in s["els"] if e.get("action")=="start")
            self.assertEqual([original[k] for k in ("x","y","w","h")],[revised[k] for k in ("x","y","w","h")])
            self.assertEqual(bundle["buttonProfile"]["buttons"],[{"slot":"pack.start","action":"volume_music_up"}])
            self.assertEqual(traffic,[])

    def test_corrupt_button_images_never_replace_existing_editor_or_simulator_drafts(self):
        with sync_playwright() as playwright, serve_simulator() as url:
            browser=playwright.chromium.launch()
            editor=browser.new_page(viewport={"width":1440,"height":950})
            editor.goto(EDITOR)
            draft=json.loads(Path(__file__).with_name("design.json").read_text())
            music=next(screen for screen in draft["screens"] if screen["name"]=="Music")
            e=next(item for item in music["els"] if item.get("action")=="next")
            png=io.BytesIO()
            Image.new("RGBA",(18,37),(255,0,180,127)).save(png,format="PNG")
            bad="data:image/png;base64,"+base64.b64encode(png.getvalue()[:33]).decode()
            e.update(buttonPicture=bad,buttonCommand="vent")
            mapped={"format":"protonlink-button-profile","version":1,
                    "buttons":[{"slot":"music.next","action":"vent","picture":bad}]}
            wrapped={"format":"protonlink-workshop","version":1,"project":draft,"buttonProfile":mapped}
            def json_file(value):
                return {"name":"buttons.json","mimeType":"application/json",
                        "buffer":json.dumps(value).encode()}
            editor.get_by_role("button",name="Music",exact=True).first.click()
            editor.locator("#layers").get_by_role("button",name="Next track",exact=True).click()
            action=editor.get_by_label("GPStar action (editor preview)")
            action.select_option("start")
            editor.locator("#file").set_input_files(json_file(wrapped))
            expect(editor.get_by_role("status")).to_contain_text("Button PNG could not be decoded on Music")
            expect(action).to_have_value("start")

            sim=browser.new_page(viewport={"width":1440,"height":950})
            bridge=[]
            sim.route("**/bridge/**",lambda route:(bridge.append(route.request.url),route.abort()))
            sim.goto(url)
            file_input=sim.locator("#simButtonProfile")
            valid={**mapped,"buttons":[{"slot":"music.next","action":"previous"}]}
            file_input.set_input_files(json_file(valid))
            expect(sim.locator("#simButtonProfileStatus")).to_contain_text("loaded")
            sim.locator("#approvedUnlock").click(delay=2200)
            old=sim.locator('#watch [data-button-slot="music.next"]')
            expect(old).to_have_accessible_name("Previous track")
            file_input.set_input_files(json_file(wrapped))
            expect(sim.locator("#simButtonProfileStatus")).to_contain_text("Button PNG could not be decoded at music.next")
            expect(old).to_have_accessible_name("Previous track")
            expect(sim.locator("#approvedUnlock")).to_have_count(0)
            self.assertEqual(bridge,[])

    def test_pending_picture_decode_never_overwrites_newer_local_edits_or_loads(self):
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch()
            page=browser.new_page(viewport={"width":1440,"height":950})
            page.goto(EDITOR)
            base=json.loads(Path(__file__).with_name("design.json").read_text())
            png=io.BytesIO()
            Image.new("RGBA",(18,37),(255,0,180,127)).save(png,format="PNG")
            music=next(screen for screen in base["screens"] if screen["name"]=="Music")
            e=next(item for item in music["els"] if item.get("action")=="next")
            e.update(buttonPicture="data:image/png;base64,"+base64.b64encode(png.getvalue()).decode(),
                     buttonCommand="vent")
            def load(value):
                page.locator("#file").set_input_files({
                    "name":"untitled.json","mimeType":"application/json",
                    "buffer":json.dumps(value).encode()})
            script="""() => {
              window.realDecode=window.createImageBitmap.bind(window);
              window.createImageBitmap=blob=>new Promise((resolve,reject)=>{
                window.finishDecode=()=>window.realDecode(blob).then(resolve,reject);
              });
            }"""
            page.evaluate(script)
            load(base)
            page.wait_for_function("typeof window.finishDecode === 'function'")
            page.get_by_role("button",name="Music",exact=True).first.click()
            page.locator("#layers").get_by_role("button",name="Next track",exact=True).click()
            action=page.get_by_label("GPStar action (editor preview)")
            action.select_option("start")
            page.evaluate("window.finishDecode()")
            expect(page.get_by_role("status")).to_contain_text("Current draft changed while opening")
            expect(action).to_have_value("start")
            page.evaluate("delete window.finishDecode")
            load(base)
            page.wait_for_function("typeof window.finishDecode === 'function'")
            newer=json.loads(Path(__file__).with_name("design.json").read_text())
            new_music=next(screen for screen in newer["screens"] if screen["name"]=="Music")
            new_next=next(item for item in new_music["els"] if item.get("action")=="next")
            new_next["buttonCommand"]="stop"
            load(newer)
            expect(page.get_by_role("status")).to_have_text("Project loaded.")
            page.get_by_role("button",name="Music",exact=True).first.click()
            page.locator("#layers").get_by_role("button",name="Next track",exact=True).click()
            expect(action).to_have_value("stop")
            page.evaluate("window.finishDecode()")
            expect(page.get_by_role("status")).to_have_text("Project loaded.")
            expect(action).to_have_value("stop")

    def test_every_browser_slot_matches_the_generated_native_profile(self):
        with TemporaryDirectory() as folder, sync_playwright() as playwright, serve_simulator() as url:
            out=Path(folder)
            bindings=("start","volume_music_up","stream_custom","sound_theme_1989","mute_toggle")
            profile={"format":"protonlink-button-profile","version":1,"buttons":[
                {"slot":slot,"action":bindings[index%len(bindings)]}
                for index,slot in enumerate(sorted(KNOWN_SLOTS))]}
            source=out/"all-fixed-slots.json"
            source.write_text(json.dumps(profile))
            exporter=Path(__file__).with_name("export_pack.py").resolve()
            args=[sys.executable,str(exporter),"--button-profile",str(source),"--out",str(out/"native")]
            if os.environ.get("PROTONLINK_TEST_CHROMIUM"):
                args+=["--chromium",os.environ["PROTONLINK_TEST_CHROMIUM"]]
            result=subprocess.run(args,capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            manifest=json.loads((out/"native/native-profile-manifest.json").read_text())["slots"]
            self.assertEqual(set(manifest),KNOWN_SLOTS)
            browser=playwright.chromium.launch()
            editor=browser.new_page()
            editor.goto(EDITOR)
            choices=editor.evaluate("equipmentActions.map(([,id])=>id)")
            self.assertEqual(set(choices),set(ACTIONS))
            self.assertEqual(len(choices),len(ACTIONS))
            page=browser.new_page(viewport={"width":1440,"height":950})
            bridge=[]
            page.route("**/bridge/**",lambda route:(bridge.append(route.request.url),route.abort()))
            page.goto(url)
            unsupported=page.evaluate("""async choices=>{
              const {buttonAction}=await import(new URL('button-profile.js',document.baseURI));
              return choices.filter(id=>!buttonAction(id,{}));
            }""",choices)
            self.assertEqual(unsupported,[])
            page.locator("#simButtonProfile").set_input_files(source)
            expect(page.locator("#simButtonProfileStatus")).to_contain_text("loaded")
            page.locator("#approvedUnlock").click(delay=2150)
            watch=page.locator("#watch")
            actual={}
            def check(group):
                expected={slot:[data["rect"],data["hold_ms"]>0] for slot,data in manifest.items()
                          if slot.startswith(group+".")}
                buttons=watch.locator("[data-button-slot]")
                expect(buttons).to_have_count(len(expected))
                positions=buttons.evaluate_all("""buttons => Object.fromEntries(buttons.map(n=>
                  [n.dataset.buttonSlot,[['left','top','width','height'].map(k=>parseInt(n.style[k],10)),
                  n.hasAttribute('data-mapped-hold')]]))""")
                self.assertEqual(positions,expected)
                actual.update(positions)
            check("music")
            watch.get_by_role("button",name="Pack",exact=True).click()
            check("pack")
            watch.get_by_role("button",name="Audio",exact=True).click()
            check("audio")
            watch.get_by_role("button",name="More",exact=True).click()
            watch.get_by_role("button",name="Stream",exact=True).click()
            check("stream")
            self.assertEqual(set(actual),KNOWN_SLOTS)
            self.assertEqual(bridge,[])

    def test_packaged_editor_touch_and_keyboard_at_phone_width(self):
        with TemporaryDirectory() as folder, sync_playwright() as playwright:
            workspace=Path(folder)
            output=workspace/"editor.zip"
            tool=Path(__file__).with_name("build_editor_release.py").resolve()
            subprocess.run([sys.executable,str(tool),"--out",str(output)],check=True)
            with ZipFile(output) as archive:
                archive.extractall(workspace/"editor")
            html=(workspace/"editor"/"visual-editor.html").as_uri()
            browser=playwright.chromium.launch()
            page=browser.new_page(viewport={"width":390,"height":844},
                                  has_touch=True,is_mobile=True,device_scale_factor=2)
            traffic=[]
            page.route("http*://**",lambda route:(traffic.append(route.request.url),route.abort()))
            page.goto(html)
            screens=page.locator("#screens")
            screens.get_by_role("button",name="Music",exact=True).tap()
            watch=page.locator("#watch")
            self.assertLessEqual(watch.bounding_box()["width"],390)
            self.assertEqual(watch.evaluate("n => [n.offsetWidth,n.offsetHeight]"),[410,502])
            layer=page.locator("#layers").get_by_role("button",name="Next track",exact=True)
            layer.tap()
            command=page.get_by_label("GPStar action (editor preview)")
            command.focus()
            command.press("End")
            expect(command).to_have_value("volume_music_up")
            expect(command).to_be_focused()
            picture=io.BytesIO()
            Image.new("RGBA",(12,37),(220,40,80,180)).save(picture,format="PNG")
            page.get_by_label("Button image",exact=True).set_input_files({
                "name":"portrait.png","mimeType":"image/png","buffer":picture.getvalue()})
            selected=watch.locator(".el.selected")
            expect(selected.locator("img")).to_be_visible()
            screens.get_by_role("button",name="Pack",exact=True).tap()
            screens.get_by_role("button",name="Music",exact=True).tap()
            layer.tap()
            expect(command).to_have_value("volume_music_up")
            expect(selected.locator("img")).to_have_css("object-fit","contain")
            overflow=page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
            self.assertFalse(overflow,"The packaged mobile editor should not require horizontal page scrolling")
            self.assertEqual(traffic,[])

    def test_repeated_large_art_replacements_keep_recent_undo_and_redo(self):
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch()
            page=browser.new_page(viewport={"width":1440,"height":950})
            page.goto(EDITOR)
            page.get_by_role("button",name="Music",exact=True).first.click()
            layer=page.locator("#layers").get_by_role("button",name="Next track",exact=True)
            layer.click()
            selector="#watch .el.selected img"
            image=page.locator(selector)
            seen=[]
            for i in range(14):
                encoded=io.BytesIO()
                noise=random.Random(221+i).randbytes(408*445*3)
                Image.frombytes("RGB",(408,445),noise).save(encoded,format="PNG")
                page.get_by_label("Button image",exact=True).set_input_files({
                    "name":f"test-{i}.png","mimeType":"image/png","buffer":encoded.getvalue()})
                if seen:
                    expect(image).not_to_have_attribute("src",seen[-1])
                else:
                    expect(image).to_be_visible()
                seen.append(image.get_attribute("src"))
            self.assertEqual(len(set(seen)),14)
            tracked=page.evaluate("""() => {
              const current=collectPictures(project);
              const old=new Set(history.flatMap(draft=>[...collectPictures(draft)]));
              return {entries:history.length,bytes:[...old].filter(value=>!current.has(value))
                .reduce((total,value)=>total+value.length,0)};
            }""")
            self.assertGreaterEqual(tracked["entries"],2)
            self.assertLess(tracked["entries"],14)
            self.assertLessEqual(tracked["bytes"],8_000_000)
            page.locator("#undo").click()
            layer.click()
            expect(image).to_have_attribute("src",seen[-2])
            page.locator("#redo").click()
            layer.click()
            expect(image).to_have_attribute("src",seen[-1])
            # An unchanged image is shared across property edits, not serialized 25 times.
            cdp=page.context.new_cdp_session(page)
            cdp.send("HeapProfiler.collectGarbage")
            before=cdp.send("Runtime.getHeapUsage")["usedSize"]
            page.evaluate("() => { for(let i=0;i<25;i++)checkpoint(); }")
            cdp.send("HeapProfiler.collectGarbage")
            after=cdp.send("Runtime.getHeapUsage")["usedSize"]
            self.assertLess(after-before,4_000_000)

    def test_one_share_zip_rehearses_edits_and_compiles_the_same_draft(self):
        with TemporaryDirectory() as folder, sync_playwright() as playwright, serve_simulator() as url:
            output=Path(folder)
            browser=playwright.chromium.launch()
            editor=browser.new_page(viewport={"width":1440,"height":950})
            traffic=[]
            editor.route("http*://**",lambda route:(traffic.append(route.request.url),route.abort()))
            editor.goto(EDITOR)
            editor.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            editor.get_by_label("GPStar action (editor preview)").select_option("mute_toggle")
            png=io.BytesIO()
            Image.new("RGBA",(18,37),(190,38,107,220)).save(png,format="PNG")
            editor.get_by_label("Button image",exact=True).set_input_files({
                "name":"share.png","mimeType":"image/png","buffer":png.getvalue()})
            editor.get_by_label("Button image fit").select_option("cover")
            palette=io.BytesIO()
            Image.new("RGB",(410,502),(17,86,113)).save(palette,format="PNG")
            music=io.BytesIO()
            Image.new("RGB",(86,80),(250,15,183)).save(music,format="PNG")
            editor.evaluate("""([palette,picture])=>{
                project.themeArt={...project.themeArt,more:palette};
                const next=project.screens.find(x=>x.name==='Music').els.find(e=>e.action==='next');
                next.buttonPicture=picture;next.buttonCommand='vent';
                render();
            }""",["data:image/png;base64,"+base64.b64encode(palette.getvalue()).decode(),
                  "data:image/png;base64,"+base64.b64encode(music.getvalue()).decode()])
            with editor.expect_download() as saved:
                editor.get_by_role("button",name="Save workshop bundle").click()
            source=output/"workshop.json"
            saved.value.save_as(source)

            directory=Path(__file__).resolve().parent
            chromium=(["--chromium",os.environ["PROTONLINK_TEST_CHROMIUM"]]
                      if os.environ.get("PROTONLINK_TEST_CHROMIUM") else [])
            share=output/"review.zip"
            result=subprocess.run([sys.executable,str(directory/"build_workshop_share.py"),
                                   "--workshop",str(source),"--out",str(share),*chromium],
                                  capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            with ZipFile(share) as archive:
                self.assertEqual(archive.namelist(),["manifest.json","workshop.json","proofs/pack-controls.png"])
                self.assertEqual(archive.read("workshop.json"),source.read_bytes())
                manifest=json.loads(archive.read("manifest.json"))
                self.assertEqual(manifest["proofKind"],"editor-pack-rehearsal")
                with Image.open(io.BytesIO(archive.read(manifest["proof"]))) as sheet:
                    self.assertEqual(sheet.size,(665,610))
                    panels={sheet.crop((12+218*(i%3),32+280*(i//3),217+218*(i%3),283+280*(i//3))).tobytes()
                            for i in range(5)}
                    self.assertEqual(len(panels),5)

            editor_zip=output/"editor.zip"
            subprocess.run([sys.executable,str(directory/"build_editor_release.py"),
                            "--out",str(editor_zip)],check=True)
            with ZipFile(editor_zip) as package:
                package.extractall(output/"packaged-editor")
            editor.goto((output/"packaged-editor/visual-editor.html").as_uri())
            editor.locator("#file").set_input_files(share)
            expect(editor.get_by_role("status")).to_have_text("Workshop bundle loaded.")
            editor.locator("#screens").get_by_role("button",name="Pack",exact=True).click()
            editor.locator("#layers").get_by_role("button",name="Start",exact=True).click()
            action=editor.get_by_label("GPStar action (editor preview)")
            expect(action).to_have_value("mute_toggle")
            expect(editor.locator("#watch .el.selected img")).to_have_css("object-fit","cover")
            damaged=output/"damaged.zip"
            damaged.write_bytes(share.read_bytes()+b"unexpected trailing bytes")
            editor.locator("#file").set_input_files(damaged)
            expect(editor.get_by_role("status")).to_contain_text("Invalid or unsupported ProtonLink review ZIP")
            expect(action).to_have_value("mute_toggle")

            sim=browser.new_page(viewport={"width":1440,"height":950})
            sim.route("**/bridge/**",lambda route:(traffic.append(route.request.url),route.abort()))
            sim.goto(url)
            sim.locator("#simButtonProfile").set_input_files(share)
            expect(sim.locator("#simButtonProfileStatus")).to_contain_text("profile loaded")
            sim.locator("#approvedUnlock").click(delay=2150)
            sim.locator("#watch").get_by_role("button",name="Pack",exact=True).click()
            mapped=sim.locator('#watch [data-button-slot="pack.start"]')
            expect(mapped).to_have_accessible_name("Toggle mute")
            expect(mapped.locator("img")).to_have_css("object-fit","cover")
            sim.locator("#simButtonProfile").set_input_files(damaged)
            expect(sim.locator("#simButtonProfileStatus")).to_contain_text("Invalid or unsupported ProtonLink review ZIP")
            expect(mapped).to_have_accessible_name("Toggle mute")
            self.assertEqual(traffic,[])

            result=subprocess.run([sys.executable,str(directory/"export_pack.py"),
                                   "--button-profile",str(share),"--out",str(output/"native"),*chromium],
                                  capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            native=json.loads((output/"native/native-profile-manifest.json").read_text())
            record=native["slots"]["pack.start"]
            self.assertEqual((record["action"],record["hold_ms"],record["fit"]),("mute_toggle",0,"cover"))
            self.assertTrue(record["custom_picture"])
            music_record=native["slots"]["music.next"]
            self.assertEqual((music_record["rect"],music_record["hold_ms"]),([298,254,77,70],1000))
            result=subprocess.run([sys.executable,str(directory/"export_pack.py"),
                                   "--out",str(output/"stock"),*chromium],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertEqual((output/"native/approved-music.png").read_bytes(),
                             (output/"stock/approved-music.png").read_bytes())
            with Image.open(output/"native/profile-music-next.png") as custom:
                self.assertEqual(custom.getpixel((custom.width//2,custom.height//2)),(250,15,183))
            with Image.open(output/"native/approved-more.png") as themed:
                self.assertEqual(themed.getpixel((15,95)),(17,86,113))

    def test_keyboard_editor_hold_never_shortcuts_a_reassigned_volume_key(self):
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch()
            page=browser.new_page(viewport={"width":1440,"height":950})
            page.goto(EDITOR)
            page.locator("#screens").get_by_role("button",name="Audio",exact=True).click()
            page.get_by_label("Search layers").fill("audio.master.up")
            page.locator("#layers button").click()
            page.get_by_label("GPStar action (editor preview)").select_option("start")
            page.locator("#preview").click()
            mapped=page.locator("#watch").get_by_role("button",name="Start pack",exact=True)
            expect(mapped).to_have_attribute("tabindex","0")
            expect(mapped).to_have_attribute("aria-description","Hold Space or Enter for 1000 milliseconds.")
            shape=mapped.evaluate("n => [n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight]")
            mapped.focus()
            page.keyboard.down("Space")
            expect(mapped.locator(".progress")).to_be_visible()
            page.keyboard.up("Space")
            page.wait_for_timeout(1050)
            expect(page.locator("#notice")).not_to_contain_text("SIMULATION: start")

            mapped.focus()
            page.keyboard.down("Enter")
            expect(mapped.locator(".progress")).to_be_visible()
            page.keyboard.press("Escape")
            expect(mapped.locator(".progress")).to_have_count(0)
            page.wait_for_timeout(1050)
            page.keyboard.up("Enter")
            expect(page.locator("#notice")).not_to_contain_text("SIMULATION: start")

            state=page.get_by_label("Preview state")
            state.select_option("offline")
            expect(mapped).to_have_attribute("aria-disabled","true")
            mapped.focus()
            page.keyboard.press("Space")
            expect(page.locator("#notice")).to_contain_text("No fresh equipment status")
            expect(mapped.locator(".progress")).to_have_count(0)

            state.select_option("ready")
            mapped.focus()
            page.keyboard.down("Space")
            expect(page.locator("#notice")).to_have_text("SIMULATION: start — no command sent")
            page.keyboard.up("Space")
            self.assertEqual(mapped.evaluate("n => [n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight]"),shape)
            expect(mapped).to_be_focused()

    def test_offline_simulator_mapped_hold_works_from_keyboard_without_live_transport(self):
        with sync_playwright() as playwright, serve_simulator() as url:
            browser=playwright.chromium.launch()
            page=browser.new_page(viewport={"width":1440,"height":950})
            traffic=[]
            page.route("**/bridge/**",lambda route:(traffic.append(route.request.url),route.abort()))
            page.goto(url)
            profile={"format":"protonlink-button-profile","version":1,
                     "buttons":[{"slot":"music.next","action":"start"}]}
            page.locator("#simButtonProfile").set_input_files({
                "name":"test.json","mimeType":"application/json","buffer":json.dumps(profile).encode()})
            expect(page.locator("#simButtonProfileStatus")).to_contain_text("loaded")
            unlock=page.get_by_role("button",name="Hold to unlock",exact=True)
            expect(unlock).to_have_attribute("tabindex","0")
            unlock.focus()
            page.keyboard.press("Space")
            expect(unlock).to_be_visible()
            page.keyboard.down("Enter")
            mapped=page.locator('#watch [data-button-slot="music.next"]')
            expect(mapped).to_be_visible()
            expect(page.locator("#watch")).to_be_focused()
            page.keyboard.up("Enter")
            pack=page.locator('#physical button[data-physical="power"]')
            expect(mapped).to_have_accessible_name("Hold to Start pack")
            expect(pack).to_have_text("PACK · OFF")

            def begin():
                page.locator("#poll").evaluate("n=>n.click()")
                mapped.focus()
                page.keyboard.down("Space")
                expect(mapped).to_have_class(re.compile(r"\bholding\b"))

            begin()
            page.keyboard.up("Space")
            expect(mapped).not_to_have_class(re.compile(r"\bholding\b"))
            page.wait_for_timeout(1050)
            expect(pack).to_have_text("PACK · OFF")

            begin()
            page.locator("#focusWatch").focus()
            expect(mapped).not_to_have_class(re.compile(r"\bholding\b"))
            page.wait_for_timeout(1050)
            page.keyboard.up("Space")
            expect(pack).to_have_text("PACK · OFF")

            begin()
            expect(pack).to_have_text("PACK · ON")
            page.keyboard.up("Space")
            self.assertEqual(traffic,[])

    def test_navigation_not_remappable_and_import_rejects_unknown_actions(self):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1440, "height": 950})
            page.goto(EDITOR)
            page.locator("#layers").get_by_role("button", name="Music", exact=True).click()
            expect(page.get_by_label("GPStar action (editor preview)")).to_have_count(0)
            expect(page.locator("#inspector")).to_contain_text("navigation or Field Lock action stays fixed")
            draft = page.evaluate("project")
            pack = next(s for s in draft["screens"] if s["name"] == "Pack")
            start = next(e for e in pack["els"] if e.get("action") == "start")
            for bad_field, bad_value, error in (
                ("buttonCommand", "/restart", "Unknown or disallowed GPStar button action"),
                ("buttonPicture", "https://example.invalid/a.png", "Invalid button image"),
            ):
                with self.subTest(bad_field=bad_field):
                    start[bad_field] = bad_value
                    page.locator("#file").set_input_files({
                        "name": "bad-project.json", "mimeType": "application/json",
                        "buffer": json.dumps(draft).encode()})
                    expect(page.get_by_role("status")).to_contain_text(error)
                    del start[bad_field]


class EditorPagesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        root = Path(folder.name)
        tool = Path(__file__).with_name("build_editor_release.py").resolve()
        subprocess.run([sys.executable, str(tool), "--out", str(root / "editor.zip")], check=True)
        with ZipFile(root / "editor.zip") as archive:
            archive.extractall(root / "editor")
        cls.entry_point = (root / "editor" / "visual-editor.html").as_uri()

    def setUp(self):
        playwright = sync_playwright().start()
        self.addCleanup(playwright.stop)
        chromium = os.environ.get("PROTONLINK_TEST_CHROMIUM")
        self.browser = playwright.chromium.launch(**({"executable_path": chromium} if chromium else {}))
        self.addCleanup(self.browser.close)
        self.page = self.browser.new_page(viewport={"width": 1440, "height": 950})
        self.errors, self.traffic = [], []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("http*://**", lambda route: (self.traffic.append(route.request.url), route.abort()))
        self.page.goto(self.entry_point)
        self.screens = self.page.locator("#screens")
        self.notice = self.page.locator("#notice")

    def tearDown(self):
        self.assertEqual(self.errors, [])
        self.assertEqual(self.traffic, [])

    def button(self, label):
        return self.page.get_by_role("button", name=label, exact=True)

    def screen(self, label):
        return self.screens.get_by_role("button", name=label, exact=True)

    def change_name(self, label, name):
        self.button(label).click()
        dialog = self.page.get_by_role("dialog", name=label.removeprefix("+ "), exact=True)
        name_edit = dialog.get_by_label("Screen name")
        expect(name_edit).to_be_focused()
        name_edit.fill(name)
        name_edit.press("Enter")

    def saved(self, label="Save project"):
        with self.page.expect_download() as saved:
            self.button(label).click()
        return json.loads(Path(saved.value.path()).read_text())

    def reopen(self, data, notice):
        self.page.locator("#file").set_input_files({
            "name": "saved.json", "mimeType": "application/json",
            "buffer": json.dumps(data).encode(),
        })
        expect(self.notice).to_contain_text(notice)

    def test_command_gates_follow_the_assignment_in_source_and_packaged_entry_points(self):
        for entry in (self.entry_point, EDITOR):
            with self.subTest(entry=entry):
                self.page.goto(entry)
                self.screen("Music").click()
                layers=self.page.locator("#layers")
                layer=layers.get_by_role("button",name="Next track",exact=True)
                layer.click()
                selected=self.page.locator("#watch .el.selected")
                slot=self.page.locator('#watch [data-id="'+selected.get_attribute("data-id")+'"]')
                get_bounds="e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]"
                bounds=slot.evaluate(get_bounds)
                command=self.page.get_by_label("GPStar action (editor preview)")
                preview=self.page.locator("#preview")
                states=self.page.get_by_label("Preview state")
                gates=self.page.get_by_role("region",name="Automatic command gates")
                def blocked(state, reason):
                    states.select_option(state)
                    expect(slot).to_have_attribute("aria-disabled","true")
                    expect(slot).to_have_attribute("title",re.compile(reason,re.I))
                    slot.press("Enter")
                    expect(self.notice).to_contain_text(re.compile(reason,re.I))
                    self.assertEqual(slot.evaluate(get_bounds),bounds)

                for year in ("1984","1989","2021","2024"):
                    layer.click()
                    command.select_option("sound_theme_"+year)
                    expect(gates).to_contain_text("Tap to activate.")
                    expect(gates).to_contain_text("advertised era command")
                    expect(gates).to_contain_text("Pack and wand both off and idle")
                    self.assertEqual(gates.locator("input, select, button").count(),0)
                    preview.click()
                    expect(slot).to_have_accessible_name("Set pack era to "+year)
                    for state,reason in (
                        ("unsupported","does not advertise"),("pack_on","both the pack and wand off"),
                        ("wand_on","both the pack and wand off"),("transition","idle equipment"),
                        ("unknown","current era is unknown"),("current","already selected"),
                    ):
                        blocked(state,reason)
                    states.select_option("pack_off")
                    expect(slot).to_have_attribute("aria-disabled","false")
                    slot.press("Enter")
                    expect(self.notice).to_contain_text("SIMULATION: sound_theme_"+year)
                    preview.click()

                for action,state,reason,allowed in (
                    ("start","pack_on","pack must be off","pack_off"),
                    ("vent","pack_off","pack must be on to vent","pack_on"),
                    ("stream_slime","stream_locked","does not report","pack_on"),
                ):
                    layer.click()
                    command.select_option(action)
                    expect(gates).to_contain_text("Hold 1000 ms")
                    with self.page.expect_download() as saved:
                        self.button("Save workshop bundle").click()
                    bundle=json.loads(Path(saved.value.path()).read_text())
                    self.assertEqual(bundle["buttonProfile"]["buttons"],[{"slot":"music.next","action":action}])
                    preview.click()
                    blocked(state,reason)
                    if action=="stream_slime":
                        blocked("stream_mode","compatible mode")
                        blocked("pack_off","pack must be on to change streams")
                        blocked("current","stream is already selected")
                    else:
                        blocked("transition","stable pack status")
                    states.select_option(allowed)
                    expect(slot).to_have_attribute("aria-disabled","false")
                    slot.press("Enter")
                    expect(self.notice).not_to_contain_text("SIMULATION: "+action)
                    slot.focus()
                    self.page.keyboard.down("Enter")
                    try:
                        expect(self.notice).to_contain_text("SIMULATION: "+action)
                    finally:
                        self.page.keyboard.up("Enter")
                    self.assertEqual(slot.evaluate(get_bounds),bounds)
                    preview.click()
                self.button("Review buttons").click()
                review=self.page.get_by_role("dialog",name="Button review")
                expect(review).to_contain_text("Hold 1000 ms")
                expect(review).to_contain_text("stream changes reported available")
                review.get_by_role("button",name="Close review").click()

    def set_property(self, label, value):
        field=self.page.locator("#inspector").get_by_label(label,exact=True)
        field.fill(str(value))
        field.press("Tab")

    def watched_geometry(self, locator):
        return locator.evaluate("e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]")

    def selected_art(self):
        id_=self.page.locator("#watch .el.selected").last.get_attribute("data-id")
        return self.page.locator(f'#watch .el[data-id="{id_}"]')

    def test_rig_tags_filter_only_display_fields_in_source_and_packaged_editor(self):
        for entry in (EDITOR,self.entry_point):
            with self.subTest(entry=entry):
                self.page.goto(entry)
                preview=self.page.locator("#preview")
                rig=self.page.get_by_label("Preview rig")
                visibility=self.page.get_by_label("Display field visibility")
                layers=self.page.locator("#layers")
                self.screen("Pack").click()
                layers.get_by_role("button",name="Start",exact=True).click()
                expect(visibility).to_have_count(0)
                self.page.get_by_label("GPStar action (editor preview)").select_option("vent")
                self.screen("Field Lock").click()
                layers.get_by_role("button",name="Hold to unlock").click()
                expect(visibility).to_have_count(0)

                self.screen("Sensors").click()
                layers.get_by_role("button",name=re.compile("Pack temperature",re.I)).click()
                temperature=self.selected_art()
                expect(visibility).to_have_value("all")
                temperature_box=self.watched_geometry(temperature)
                layers.get_by_role("button",name=re.compile("Pack battery",re.I)).click()
                battery=self.selected_art()
                expect(visibility).to_have_value("all")
                battery_box=self.watched_geometry(battery)

                masks=self.page.locator("#watch .rig-field-mask")
                def mask_boxes():
                    return masks.evaluate_all(
                        "nodes=>nodes.map(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight])"
                    )

                preview.click()
                rig.select_option("unknown")
                expect(battery).to_be_visible()
                expect(temperature).to_have_count(0)
                self.assertIn(temperature_box,mask_boxes())
                self.assertNotIn(battery_box,mask_boxes())
                preview.click()
                layers.get_by_role("button",name=re.compile("Pack battery",re.I)).click()
                visibility.select_option("gpstar-ii")
                preview.click()

                for mode in ("unknown","gpstar-i","gpstar-ii"):
                    rig.select_option(mode)
                    for field,box in ((battery,battery_box),(temperature,temperature_box)):
                        if mode=="gpstar-ii":
                            expect(field).to_be_visible()
                            self.assertNotIn(box,mask_boxes())
                        else:
                            expect(field).to_have_count(0)
                            self.assertIn(box,mask_boxes())
                preview.click()

                self.change_name("+ Add screen","Tags rehearsal")
                controls={}
                for label,value,y in (("All status","all",145),("Gen I readout","gpstar-i",230),("Gen II readout","gpstar-ii",315)):
                    self.button("+ label").click()
                    node=self.selected_art()
                    self.set_property("Text",label)
                    self.set_property("Y (px)",y)
                    visibility.select_option(value)
                    controls[value]=(node,self.watched_geometry(node))
                self.button("Undo").click()
                layers.get_by_role("button",name="Gen II readout").click()
                expect(visibility).to_have_value("all")
                self.button("Redo").click()
                layers.get_by_role("button",name="Gen II readout").click()
                expect(visibility).to_have_value("gpstar-ii")

                preview.click()
                for mode in ("unknown","gpstar-i","gpstar-ii"):
                    rig.select_option(mode)
                    for value,(node,dimensions) in controls.items():
                        if value=="all" or value==mode:
                            expect(node).to_be_visible()
                            self.assertEqual(self.watched_geometry(node),dimensions)
                        else:
                            expect(node).to_have_count(0)
                    expect(self.page.locator("#watch").get_by_role("button",name="Pack",exact=True)).to_be_visible()
                preview.click()
                source=self.saved()
                saved=self.saved("Save workshop bundle")
                expect(self.notice).to_contain_text("Generation tags are preserved")
                self.assertEqual(saved["buttonProfile"]["buttons"],[{"slot":"pack.start","action":"vent"}])
                self.assertEqual(saved["project"], source)
                custom=next(s for s in source["screens"] if s["name"]=="Tags rehearsal")
                self.assertEqual({e["text"]:e.get("rigVisibility") for e in custom["els"] if e["text"] in
                    ("All status","Gen I readout","Gen II readout")},
                    {"All status":None,"Gen I readout":"gpstar-i","Gen II readout":"gpstar-ii"})

                for doc,status in ((source,"Project loaded"),(saved,"Workshop bundle loaded")):
                    self.reopen(doc,status)
                    self.screen("Tags rehearsal").click()
                    layers.get_by_role("button",name="Gen I readout").click()
                    expect(visibility).to_have_value("gpstar-i")
                self.button("Export LVGL layout (legacy)").click()
                expect(self.notice).to_contain_text("cannot preserve generation visibility")
                self.button("Review layout export").click()
                review=self.page.get_by_role("dialog",name="Layout export support")
                expect(review).to_contain_text("watch, and legacy LVGL header do not apply them")
                expect(review).to_contain_text("Gen I readout")
                review.get_by_role("button",name="Close layout export review").click()

                pack=next(s for s in source["screens"] if s["name"]=="Pack")
                start=next(e for e in pack["els"] if e["action"]=="start")
                start["rigVisibility"]="gpstar-ii"
                self.reopen(source,"Invalid rig visibility")
                expect(self.screen("Tags rehearsal")).to_have_attribute("aria-current","true")
                del start["rigVisibility"]
                tagged=next(e for e in custom["els"] if e["text"]=="Gen II readout")
                tagged["rigVisibility"]="unknown"
                self.reopen(source,"Invalid rig visibility")
                expect(self.screen("Tags rehearsal")).to_have_attribute("aria-current","true")

    def test_layout_handles_group_nudge_zoom_history_and_original_reset(self):
        self.change_name("+ Add screen","Geometry rehearsal")
        self.button("+ label").click()
        first=self.selected_art()
        self.set_property("Text","Reference line")
        initial=self.watched_geometry(first)
        self.assertEqual(self.page.locator("#watch .layout-handle").count(),8)
        handle=self.page.get_by_role("button",name="Resize bottom right",exact=True)
        handle.scroll_into_view_if_needed()
        pos=handle.bounding_box()
        x,y=pos["x"]+pos["width"]/2,pos["y"]+pos["height"]/2
        self.page.mouse.move(x,y)
        self.page.mouse.down()
        self.page.keyboard.down("Shift")
        self.page.keyboard.down("Alt")
        self.page.mouse.move(x+45,y+15,steps=5)
        self.page.keyboard.up("Shift")
        self.page.keyboard.up("Alt")
        self.page.mouse.up()
        changed=self.watched_geometry(first)
        self.assertGreater(changed[2],initial[2])
        self.assertAlmostEqual(changed[2]/changed[3],initial[2]/initial[3],places=1)
        self.button("Undo").click()
        self.assertEqual(self.watched_geometry(first),initial)
        self.button("Redo").click()
        self.assertEqual(self.watched_geometry(first),changed)

        self.page.get_by_label("Zoom",exact=True).select_option(".5")
        expect(self.page.locator("#frame")).to_have_css("zoom","0.5")
        layer=self.page.locator("#layers").get_by_role("button",name="Reference line",exact=True)
        layer.click()
        self.assertEqual(self.watched_geometry(first),changed)
        first.scroll_into_view_if_needed()
        pos=first.bounding_box()
        x,y=pos["x"]+pos["width"]/2,pos["y"]+pos["height"]/2
        self.page.mouse.move(x,y)
        self.page.mouse.down()
        self.page.mouse.move(x-12,y+10,steps=3)
        self.page.keyboard.press("Escape")
        self.page.mouse.up()
        self.assertEqual(self.watched_geometry(first),changed)
        expect(self.notice).to_contain_text("Drag cancelled")
        self.button("Reset original geometry").click()
        self.assertEqual(self.watched_geometry(first),initial)
        expect(first).to_contain_text("Reference line")

        self.button("+ label").click()
        second=self.selected_art()
        self.set_property("Text","Second line")
        self.set_property("Y (px)",280)
        second_before=self.watched_geometry(second)
        layer.click(modifiers=["Shift"])
        expect(self.page.locator("#inspector")).to_contain_text("Group geometry")
        expect(self.page.locator("#layoutDimensions")).to_contain_text("2 layers")
        self.page.locator("#watch").evaluate("e=>{e.tabIndex=0;e.focus()}")
        self.page.keyboard.press("Shift+ArrowDown")
        self.assertEqual(self.watched_geometry(first)[1],initial[1]+10)
        self.assertEqual(self.watched_geometry(second)[1],second_before[1]+10)
        self.button("Undo").click()
        self.assertEqual(self.watched_geometry(first),initial)
        self.assertEqual(self.watched_geometry(second),second_before)
        self.page.get_by_label("Zoom",exact=True).select_option("1")
        self.assertEqual(self.page.locator("#watch").evaluate("e=>e.getBoundingClientRect().width"),410)

    def test_layout_touch_bounds_validate_and_dispatch_through_existing_gates(self):
        self.change_name("+ Add screen","Touch rehearsal")
        self.button("+ button").click()
        art=self.selected_art()
        self.page.get_by_label("GPStar action (editor preview)").select_option("vent")
        art_before=self.watched_geometry(art)
        self.page.get_by_label("Separate touch bounds").check()
        self.set_property("Touch width (px)",270)
        self.button("Touch bounds").click()
        expect(self.page.locator("#watch .layout-touch").filter(visible=True).first).to_be_visible()
        self.page.locator("#preview").click()
        hit=self.page.locator("#watch .layout-hit")
        expect(hit).to_have_accessible_name("Vent pack")
        self.assertEqual(self.watched_geometry(hit),[100,175,270,70])
        self.assertEqual(self.watched_geometry(art),art_before)
        point=hit.bounding_box()
        self.page.get_by_label("Preview state").select_option("pack_off")
        expect(hit).to_have_attribute("aria-disabled","true")
        hit.press("Enter")
        expect(self.notice).to_contain_text("pack must be on to vent")
        self.page.get_by_label("Preview state").select_option("pack_on")
        point=hit.bounding_box()
        self.page.mouse.move(point["x"]+point["width"]-10,point["y"]+15)
        self.page.mouse.down()
        try:
            expect(self.notice).to_contain_text("SIMULATION: vent")
        finally:
            self.page.mouse.up()

        self.page.locator("#preview").click()
        self.page.locator("#layers").get_by_role("button",name="BUTTON",exact=True).click()
        self.set_property("Touch width (px)",28)
        expect(self.page.locator("#layoutWarnings")).to_contain_text("smaller than 44 × 44 px")
        self.set_property("Width (px)",12)
        expect(self.page.locator("#layoutWarnings")).to_contain_text("label may be clipped")
        self.page.locator("#preview").click()
        expect(hit).to_have_attribute("aria-disabled","true")
        hit.press("Enter")
        expect(self.notice).to_contain_text("smaller than 44 × 44 px")
        self.page.locator("#preview").click()
        workshop=self.saved("Save workshop bundle")
        self.assertEqual(workshop["buttonProfile"]["buttons"],[])
        self.reopen(workshop,"Workshop bundle loaded")
        self.screen("Touch rehearsal").click()
        self.button("Review layout export").click()
        report=self.page.get_by_role("dialog",name="Layout export support")
        expect(report).to_contain_text("Touch rehearsal (custom screen)")
        expect(report).to_contain_text("only supported slot artwork and commands transfer")
        report.get_by_role("button",name="Close layout export review").click()

    def test_layout_stack_selection_guides_overlap_and_group_resize(self):
        self.change_name("+ Add screen","Stack rehearsal")
        self.button("+ label").click()
        lower=self.selected_art()
        self.set_property("Text","Lower layer")
        self.button("+ label").click()
        upper=self.selected_art()
        self.set_property("Text","Upper layer")
        upper.scroll_into_view_if_needed()
        box=upper.bounding_box()
        self.page.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
        self.page.keyboard.down("Alt")
        self.page.keyboard.down("Shift")
        self.page.mouse.down()
        self.page.mouse.up()
        self.page.keyboard.up("Shift")
        self.page.keyboard.up("Alt")
        expect(lower).to_have_class(re.compile(r"\bselected\b"))
        self.set_property("Y (px)",275)
        self.page.locator("#layers").get_by_role("button",name="Upper layer",exact=True).click(modifiers=["Shift"])
        handle=self.page.get_by_role("button",name="Resize bottom",exact=True)
        handle.scroll_into_view_if_needed()
        handle.press("ArrowDown")
        self.assertGreater(self.watched_geometry(lower)[1]+self.watched_geometry(lower)[3],345)
        self.assertEqual(self.watched_geometry(upper)[1],175)

        # Align to the other layer's 100 px edge, then bypass guides and grid.
        self.page.locator("#layers").get_by_role("button",name="Lower layer",exact=True).click()
        self.set_property("X (px)",119)
        lower.scroll_into_view_if_needed()
        point=lower.bounding_box()
        x,y=point["x"]+point["width"]/2,point["y"]+point["height"]/2
        self.page.mouse.move(x,y)
        self.page.mouse.down()
        self.page.mouse.move(x-18,y,steps=4)
        expect(self.page.locator("#watch .layout-guide").first).to_be_visible()
        self.page.mouse.up()
        self.assertEqual(self.watched_geometry(lower)[0],100)

        self.button("+ button").click()
        first=self.selected_art()
        self.page.get_by_label("GPStar action (editor preview)").select_option("next")
        self.button("+ button").click()
        second=self.selected_art()
        self.page.get_by_label("GPStar action (editor preview)").select_option("previous")
        old=self.watched_geometry(first)
        expect(self.page.locator("#layoutWarnings")).to_contain_text("touch target overlaps")
        self.set_property("Y (px)",265)
        self.assertEqual(self.watched_geometry(first),old)
        self.assertNotEqual(self.watched_geometry(second),old)
        expect(self.page.locator("#layoutWarnings")).not_to_contain_text("touch target overlaps")

    def test_layout_safe_bleed_and_inspected_autosave_backup(self):
        self.change_name("+ Add screen","Safety rehearsal")
        self.button("+ panel").click()
        panel=self.selected_art()
        start=self.watched_geometry(panel)
        self.set_property("X (px)",0)
        self.assertEqual(self.watched_geometry(panel),start)
        expect(self.notice).to_contain_text("rounded usable area")
        self.page.get_by_label("Allow decorative bleed").check()
        self.set_property("X (px)",0)
        self.assertEqual(self.watched_geometry(panel)[0],0)
        self.set_property("Text","Recovered panel")
        expect(self.page.locator("#layoutAutosaveStatus")).to_have_text("Draft autosaved locally.")
        data=self.saved("Download backup")
        self.page.reload()
        expect(self.screen("Safety rehearsal")).to_have_count(0)
        self.button("Recover autosave").click()
        dialog=self.page.get_by_role("dialog",name="Inspect draft before opening")
        expect(dialog).to_contain_text("Autosaved draft")
        expect(self.screen("Safety rehearsal")).to_have_count(0)
        dialog.get_by_role("button",name="Open inspected draft").click()
        expect(self.screen("Safety rehearsal")).to_have_attribute("aria-current","true")
        expect(self.page.locator("#watch")).to_contain_text("Recovered panel")

        # Choose the portable backup through the real Open project control; a
        # modal shows a summary and cannot replace the draft before acceptance.
        with self.page.expect_file_chooser() as chosen:
            self.button("Open project").click()
        chosen.value.set_files({"name":"backup.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
        expect(dialog).to_contain_text("backup.json")
        dialog.get_by_role("button",name="Keep current draft").click()
        expect(self.screen("Safety rehearsal")).to_have_attribute("aria-current","true")

    def test_create_link_rename_remove_cancel_and_undo_redo(self):
        self.screen("Pack").click()
        self.change_name("+ Add screen", "pACk")
        expect(self.page.locator("#screenFormError")).to_contain_text("reserved")
        self.page.keyboard.press("Escape")
        self.change_name("+ Add screen", "  My Workshop  ")
        page = self.screen("My Workshop")
        expect(page).to_be_focused()
        stable_id = page.get_attribute("data-route")
        self.assertRegex(stable_id, r"^page-[a-zA-Z0-9_-]+$")
        self.button("Undo").click()
        expect(page).to_have_count(0)
        expect(self.screen("Pack")).to_have_attribute("aria-current", "true")
        self.button("Redo").click()
        expect(page).to_have_attribute("data-route", stable_id)
        expect(page).to_have_attribute("aria-current", "true")
        self.screen("Pack").click()
        self.button("+ button").click()
        # Keep the editor-only nav above the stock Start/Stop touch regions.
        self.set_property("Y (px)",120)
        choose_target = self.page.get_by_label("Navigate to screen", exact=True)
        choose_target.select_option(label="My Workshop (custom screen)")
        self.button("▶ Preview").click()
        self.page.locator("#watch").get_by_role("button", name="My Workshop", exact=True).press("Enter")
        expect(page).to_have_attribute("aria-current", "true")
        self.button("■ Edit").click()
        self.change_name("Rename screen", "Parade setup")
        expect(self.screen("Parade setup")).to_have_attribute("data-route", stable_id)
        self.screen("Pack").click()
        self.button("▶ Preview").click()
        self.page.locator("#watch").get_by_role("button", name="Parade setup", exact=True).press("Enter")
        expect(self.screen("Parade setup")).to_have_attribute("aria-current", "true")
        self.button("■ Edit").click()
        original = self.saved("Save workshop bundle")
        self.reopen(original, "Workshop bundle loaded.")
        expect(self.screen("Parade setup")).to_have_attribute("data-route", stable_id)
        self.screen("Parade setup").click()
        seen = []
        def dismiss(dialog):
            seen.append(dialog.message)
            dialog.dismiss()
        self.page.once("dialog", dismiss)
        self.button("Remove screen").click()
        self.assertIn("1 incoming link(s)", seen[0])
        expect(self.screen("Parade setup")).to_be_visible()
        self.page.once("dialog", lambda dialog: dialog.accept())
        self.button("Remove screen").click()
        expect(self.screen("Parade setup")).to_have_count(0)
        expect(self.screen("About")).to_have_attribute("aria-current", "true")
        self.assertFalse(any(layer.get("target") == stable_id
            for screen in self.saved()["screens"] for layer in screen["els"]))
        self.button("Undo").click()
        expect(self.screen("Parade setup")).to_have_attribute("aria-current", "true")
        restored = self.saved()
        self.assertTrue(any(layer.get("target") == stable_id
            for screen in restored["screens"] for layer in screen["els"]))
        self.button("Redo").click()
        expect(self.screen("Parade setup")).to_have_count(0)
        expect(self.screen("About")).to_have_attribute("aria-current", "true")

    def test_optional_hide_restore_keeps_stock_routes_and_persists(self):
        for name in ("Field Lock", "Connection", "Pack"):
            self.screen(name).click()
            expect(self.button("Remove screen")).to_be_hidden()
            expect(self.button("Hide optional screen")).to_be_hidden()
        self.screen("About").click()
        self.button("Hide optional screen").click()
        expect(self.screen("About")).to_have_count(0)
        self.screen("More").click()
        self.button("▶ Preview").click()
        link = self.page.locator("#watch").get_by_role("button", name="About", exact=True)
        expect(link).to_have_attribute("aria-disabled", "true")
        link.press("Enter")
        expect(self.notice).to_contain_text("About is hidden")
        expect(self.screen("More")).to_have_attribute("aria-current", "true")
        self.button("■ Edit").click()
        original = self.saved("Save workshop bundle")
        stock = next(p for p in original["project"]["screens"] if p["name"] == "About")
        self.assertTrue(stock["editorHidden"])
        self.assertNotIn("pageId", stock)
        self.assertTrue(any(e.get("target") == "About" for p in original["project"]["screens"] for e in p["els"]))
        self.reopen(original, "Workshop bundle loaded.")
        expect(self.screen("About")).to_have_count(0)
        self.button("Restore About").click()
        expect(self.screen("About")).to_have_attribute("aria-current", "true")
        self.button("Undo").click()
        expect(self.screen("About")).to_have_count(0)
        self.button("Redo").click()
        expect(self.screen("About")).to_have_attribute("aria-current", "true")
        self.screen("More").click()
        self.button("▶ Preview").click()
        self.page.locator("#watch").get_by_role("button", name="About", exact=True).press("Enter")
        expect(self.screen("About")).to_have_attribute("aria-current", "true")

    def test_legacy_name_links_migrate_and_invalid_ids_leave_draft_intact(self):
        project = self.saved()
        page = {"name": "Legacy custom", "els": []}
        project["screens"].append(page)
        pack = next(s for s in project["screens"] if s["name"] == "Pack")
        incoming = dict(next(e for e in pack["els"] if e["type"] == "button"),
                        id="test_legacy_route", target=page["name"], text="Legacy route", action="next")
        pack["els"].append(incoming)
        self.reopen(project, "Project loaded.")
        stable_id = self.screen("Legacy custom").get_attribute("data-route")
        self.assertTrue(stable_id.startswith("page-"))
        out = self.saved()
        migrated = next(e for s in out["screens"] for e in s["els"] if e["id"] == incoming["id"])
        self.assertEqual(migrated["target"], stable_id)
        self.reopen(out, "Project loaded.")
        expect(self.screen("Legacy custom")).to_have_attribute("data-route", stable_id)
        out["screens"].append({"name": "Counterfeit", "els": [], "pageId": stable_id})
        self.reopen(out, "Invalid or duplicate custom screen ID")
        expect(self.screen("Counterfeit")).to_have_count(0)
        expect(self.screen("Legacy custom")).to_have_attribute("data-route", stable_id)
        out["screens"].pop()
        next(s for s in out["screens"] if s["name"] == "Field Lock")["editorHidden"] = True
        self.reopen(out, "Only an optional screen can be hidden")
        expect(self.screen("Field Lock")).to_be_visible()
        self.screen("Legacy custom").click()
        self.page.once("dialog", lambda dialog: dialog.accept())
        self.button("Remove screen").click()
        cleared = next(e for s in self.saved()["screens"] for e in s["els"] if e["id"] == incoming["id"])
        self.assertEqual((cleared["target"], cleared["action"]), ("", ""))

    def test_mobile_add_remove_and_hide_presets(self):
        self.page.set_viewport_size({"width": 390, "height": 850})
        self.change_name("+ Add screen", "Night Shift")
        expect(self.screen("Night Shift")).to_have_attribute("aria-current", "true")
        self.assertFalse(self.page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"))
        self.page.once("dialog", lambda dialog: dialog.accept())
        self.button("Remove screen").click()
        expect(self.screen("Night Shift")).to_have_count(0)
        self.screen("Presets").click()
        self.button("Hide optional screen").click()
        self.button("Restore Presets").click()
        expect(self.screen("Presets")).to_have_attribute("aria-current", "true")


if __name__ == "__main__":
    unittest.main()

