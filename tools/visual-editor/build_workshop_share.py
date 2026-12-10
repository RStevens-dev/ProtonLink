"""Build one portable editable Workshop plus a genuine offline Pack proof sheet."""
import argparse
import json
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image
from playwright.sync_api import sync_playwright, expect

from export_pack import capture_pack_state_proof
from compile_local_workshop import plan as plan_local_layout
from native_button_profile import MAX_WORKSHOP_FILE, parse_native_profile
from theme_kit import validate_theme
from workshop_archive import write_share


def make_share(workshop, out, executable=None):
    if not workshop.is_file() or workshop.stat().st_size > MAX_WORKSHOP_FILE:
        raise ValueError("Choose a saved Workshop JSON up to 16 MB")
    raw = workshop.read_bytes()
    source=json.loads(raw)
    if source.get("format")!="protonlink-workshop":
        raise ValueError("Choose a saved Workshop (not a plain project).")
    has_fixed_buttons=bool(source.get("buttonProfile",{}).get("buttons"))
    if has_fixed_buttons:
        parse_native_profile(raw)  # Reject invalid fixed-slot customizations.
    with TemporaryDirectory() as temp, sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=executable)
        page = chromium.new_page(viewport={"width":1440, "height":1000}, device_scale_factor=1)
        page.route("http*://**", lambda route: route.abort())
        page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
        reference=page.evaluate("() => JSON.parse(JSON.stringify(project))")
        page.locator("#file").set_input_files(
            {"name": "workshop.json", "mimeType":"application/json", "buffer":raw})
        status = page.get_by_role("status")
        expect(status).to_have_text("Workshop bundle loaded.")
        # The proof is explicitly from the Editor, not a deployable watch.
        design=page.evaluate("() => JSON.parse(JSON.stringify(project))")
        has_authored_pages=any(screen.get("pageId") for screen in design["screens"])
        try:
            validate_theme(design,reference,allow_editor_rig_tags=True)
        except ValueError:
            # Moved and custom layouts need the same strict validation as
            # a local firmware build, not the stock fixed-art contract.
            plan_local_layout(design,reference)
        else:
            if has_authored_pages:
                plan_local_layout(design,reference)
            elif not has_fixed_buttons:
                raise ValueError("Review ZIP needs a fixed-button customization or buildable custom layout.")
        page.evaluate("""() => {
            document.getElementById('workspace').style.background='#000';
            document.getElementById('watch').style.boxShadow='none';
        }""")
        page.evaluate("() => document.fonts.ready")
        page.wait_for_function("!document.fonts||document.fonts.status==='loaded'")
        watch = page.locator("#watch")

        def capture():
            image = Image.open(BytesIO(watch.screenshot(animations="disabled",scale="css"))).convert("RGB")
            if image.size != (410,502):
                raise ValueError(f"Unexpected editor proof dimensions: {image.size}")
            return image

        proof = capture_pack_state_proof(page,capture,Path(temp)/"proof.png")
        write_share(out,raw,proof.read_bytes())
        chromium.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workshop", type=Path, required=True, help="JSON from Save workshop bundle")
    parser.add_argument("--out", type=Path, required=True, help="Path to a new review ZIP")
    parser.add_argument("--chromium", help="Optional installed Chromium executable")
    args = parser.parse_args()
    try:
        make_share(args.workshop, args.out, args.chromium)
    except (ValueError, OSError, AssertionError) as error:
        parser.exit(1, f"Could not create the review ZIP: {error}\n")
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()

