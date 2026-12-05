#!/usr/bin/env python3
"""Exercise the offline editor in Chromium, with no GPStar transport."""
import io
import json
from pathlib import Path
import unittest

from PIL import Image
from playwright.sync_api import expect, sync_playwright


EDITOR = Path(__file__).with_name("index.html").resolve().as_uri()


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
            bounds = slot.bounding_box()
            action = page.get_by_label("GPStar action (editor preview)")
            action.select_option("vent")
            expect(page.locator("#inspector")).to_contain_text("1000 ms hold")

            png = io.BytesIO()
            Image.new("RGBA", (18, 37), (255, 0, 180, 127)).save(png, format="PNG")
            page.get_by_label("Button image", exact=True).set_input_files(
                {"name": "spark.png", "mimeType": "image/png", "buffer": png.getvalue()})
            expect(slot.locator("img")).to_be_visible()
            expect(slot.locator("img")).to_have_css("object-fit", "contain")
            self.assertEqual(slot.bounding_box(), bounds)
            self.assertEqual(slot.locator("img").evaluate(
                "img => [img.naturalWidth, img.naturalHeight]"), [18, 37])

            with page.expect_download() as saved:
                page.get_by_role("button", name="Save project", exact=True).click()
            saved_path = Path(saved.value.path())
            data = json.loads(saved_path.read_text())
            original = next(e for s in data["screens"] for e in s["els"] if e["id"] == element_id)
            self.assertEqual(original["action"], "next")
            self.assertEqual(original["buttonCommand"], "vent")
            self.assertTrue(original["buttonPicture"].startswith("data:image/png;base64,"))

            page.reload()
            page.locator("#file").set_input_files(saved_path)
            expect(page.get_by_role("status")).to_have_text("Project loaded.")
            page.get_by_role("button", name="Music", exact=True).first.click()
            button.click()
            expect(action).to_have_value("vent")
            expect(slot.locator("img")).to_be_visible()
            self.assertEqual(slot.bounding_box(), bounds)

            page.get_by_role("button", name="Preview", exact=False).first.click()
            slot.click(delay=100)
            expect(page.get_by_role("status")).not_to_contain_text("SIMULATION: vent")
            slot.click(delay=1100)
            expect(page.get_by_role("status")).to_have_text("SIMULATION: vent — no command sent")
            self.assertEqual(http, [])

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


if __name__ == "__main__":
    unittest.main()

