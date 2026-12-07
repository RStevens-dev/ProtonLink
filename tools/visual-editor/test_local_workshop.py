"""Build a portable local-build fixture from the actual offline Visual Editor.

Run from a checkout:
    python tools/visual-editor/test_local_workshop.py --out /tmp/parade.json
Use --chromium for an existing Chromium executable rather than Playwright's browser.
"""
from __future__ import annotations

import argparse
import base64
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright


EDITOR = Path(__file__).with_name("index.html").resolve()
PAGE_ID = "page-parade-fixture"
ENTRY_ID = "fixture_open_parade"
VENT_ID = "fixture_vent"
EXIT_ID = "fixture_return_pack"
GEN_I_ID = "fixture_gen_i"
GEN_II_ID = "fixture_gen_ii"
ART_ID = "fixture_parade_art"
TEMP_ID = "fixture_pack_temp"


def make_badge() -> str:
    """Create a small translucent fixture; no third-party image files."""
    im = Image.new("RGBA", (72, 42), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    draw.rounded_rectangle((1, 1, 70, 40), radius=8, fill=(28, 66, 43, 230),
                           outline=(143, 232, 154, 255), width=2)
    draw.polygon([(20, 31), (27, 12), (36, 23), (47, 10), (54, 32)],
                 fill=(221, 207, 115, 255))
    data = BytesIO()
    im.save(data, format="PNG")
    return "data:image/png;base64," + base64.b64encode(data.getvalue()).decode("ascii")


def make_local_workshop(output: Path, executable: str | None = None) -> dict:
    """Save an editor-authored test project and verify its offline Preview."""
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright, playwright.chromium.launch(
        executable_path=executable,
    ) as browser:
        tab = browser.new_page(viewport={"width": 1440, "height": 1000})
        requests, errors = [], []

        def block_network(route):
            requests.append(route.request.url)
            route.abort()

        tab.route("http*://**", block_network)
        tab.on("pageerror", lambda error: errors.append(str(error)))
        tab.goto(EDITOR.as_uri())
        tab.evaluate(
            """([pageId,entryId,ventId,exitId,firstId,secondId,artId,badge,tempId]) => {
                checkpoint();
                const pack=current();
                const stock=pack.els.find(e=>e.action==='vent');
                // Keep the same stock action, but exercise the older Workshop
                // projected-profile flow alongside the full design build.
                stock.buttonCommand='vent';
                pack.els.push(btn('PARADE',112,120,186,58,
                    {id:entryId,target:pageId,customLayer:true,font:16}));
                const parade=page('Parade',[
                    item('image','',169,108,72,42,
                         {id:artId,src:badge,customLayer:true}),
                    label('GPSTAR GEN I DISPLAY',72,159,266,27,
                         {id:firstId,rigVisibility:'gpstar-i',customLayer:true}),
                    label('GPSTAR GEN II DISPLAY',72,159,266,27,
                         {id:secondId,rigVisibility:'gpstar-ii',customLayer:true,
                          binding:'pack_voltage',bindingFormat:'sample'}),
                    label('Pack Temperature',72,188,266,20,
                         {id:tempId,customLayer:true,binding:'pack_temperature',bindingFormat:'sample'}),
                    btn('HOLD TO VENT',132,225,146,54,
                         {id:ventId,font:16,buttonCommand:'vent',customLayer:true,
                          touchBounds:{x:100,y:213,w:210,h:81},
                          layoutOrigin:{art:{x:100,y:175,w:210,h:70},touch:null}}),
                    btn('RETURN TO PACK',100,352,210,55,
                         {id:exitId,target:'Pack',customLayer:true,font:16}),
                ],false);
                parade.pageId=pageId;
                project.screens.push(parade);
                render();
            }""",
            [PAGE_ID, ENTRY_ID, VENT_ID, EXIT_ID, GEN_I_ID, GEN_II_ID, ART_ID, make_badge(), TEMP_ID],
        )
        tab.get_by_role("button", name="Check for Watch", exact=True).click()
        expect(tab.locator("#watchCheckSummary")).to_contain_text("passed for 2 pages")
        tab.locator("#watchCheckDialog").get_by_role("button", name="Close").click()
        canvas = tab.locator("#watch")
        preview = tab.locator("#preview")
        preview.click()
        canvas.get_by_role("button", name="Parade", exact=True).press("Enter")
        expect(tab.locator("#screenTitle")).to_have_text("Parade")
        rig = tab.get_by_label("Preview rig")
        for value, first, second in (
            ("unknown", 0, 0), ("gpstar-i", 1, 0), ("gpstar-ii", 0, 1)
        ):
            rig.select_option(value)
            expect(canvas.locator(f'[data-id="{GEN_I_ID}"]')).to_have_count(first)
            readout = canvas.locator(f'[data-id="{GEN_II_ID}"]')
            expect(readout).to_have_count(second)
            expect(canvas.locator(f'[data-id="{TEMP_ID}"]')).to_have_count(second)
            if second:
                expect(canvas.locator(f'[data-id="{TEMP_ID}"]')).to_contain_text("21.3 °C")
                expect(readout).to_contain_text("5.14 V")
        tab.locator("#reviewState").select_option("offline")
        expect(canvas.locator(f'[data-id="{TEMP_ID}"]')).to_have_count(0)
        tab.locator("#reviewState").select_option("ready")
        expect(canvas.locator(f'[data-id="{ART_ID}"]')).to_be_visible()
        touch = canvas.locator(f'[data-hit-for="{VENT_ID}"]')
        logical_rect = "(e) => [e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]"
        assert touch.evaluate(logical_rect) == [100, 213, 210, 81]
        art = canvas.locator(f'[data-id="{VENT_ID}"]')
        assert art.evaluate(logical_rect) == [132, 225, 146, 54]
        expect(touch).to_have_accessible_name("Vent pack")
        expect(touch).to_have_attribute("aria-description", "Hold Space or Enter for 1000 milliseconds.")
        tab.get_by_label("Preview state").select_option("pack_off")
        expect(touch).to_have_attribute("aria-disabled", "true")
        tab.get_by_label("Preview state").select_option("pack_on")
        expect(touch).to_have_attribute("aria-disabled", "false")
        touch.press("Enter")
        expect(tab.locator("#notice")).not_to_contain_text("SIMULATION: vent")
        touch.focus()
        tab.keyboard.down("Enter")
        try:
            expect(tab.locator("#notice")).to_contain_text("SIMULATION: vent")
        finally:
            tab.keyboard.up("Enter")
        canvas.get_by_role("button", name="Pack", exact=True).press("Enter")
        expect(tab.locator("#screenTitle")).to_have_text("Pack")
        with tab.expect_download() as download:
            tab.get_by_role("button", name="Save workshop bundle", exact=True).click()
        download.value.save_as(output)
        assert not requests, requests
        assert not errors, errors
    return json.loads(output.read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--chromium", help="Use this local Chromium executable.")
    options = parser.parse_args()
    make_local_workshop(options.out, options.chromium)
    print(f"Wrote verified local-build Workshop fixture to {options.out}")
