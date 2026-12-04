#!/usr/bin/env python3
"""Build the standalone creator template and the editable collection from source."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image
from playwright.sync_api import expect, sync_playwright

from build_alternate_packs import THEMES as EARLY, package_one, verify_runtime_geometry
from build_creator_template import TEMPLATE, neutral_art, package_template
from build_editor_release import editor_html
from build_requested_styles import THEMES as RETRO, renderer
from build_theme_proof_sheets import presets
from theme_kit import SCREENS, slug

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
TEMPLATE_ZIP = "ProtonLink-Theme-Template.zip"
COLLECTION_ZIP = "ProtonLink-Editable-Theme-Packs.zip"


def original_pack(work, chromium):
    dest = work / "original"
    review = work / "original.zip"
    command = [sys.executable, str(HERE / "export_pack.py"), "--out", str(dest),
               "--browser-out", str(dest / "approved-assets.js"), "--review-zip", str(review)]
    if chromium:
        command += ["--chromium", chromium]
    subprocess.run(command, check=True)
    verify_runtime_geometry(dest / "approved-assets.js")
    return review


def remaster_members(destination, source, key, work):
    prefix = f"packs/{key}/"
    excluded = {"source/visual-editor.html", "visual-editor.html", "SWAP-IN.txt", "README.md"}
    with ZipFile(source) as archive:
        for member in archive.namelist():
            if member == "manifest.json" and key == "original":
                manifest = json.loads(archive.read(member))
                manifest["theme"] = {"id": "original", "title": "Original Beta 1"}
                destination.writestr(prefix + member, json.dumps(manifest, indent=2) + "\n")
            elif member not in excluded:
                destination.writestr(prefix + member, archive.read(member))
        if key != "original":
            return
        # The original pack's repo sources are editor layers and raster reference art.
        # Preserve those masters without claiming a layered industrial SVG exists.
        for screen in SCREENS:
            name = slug(screen)
            src = "pack-background.png" if name == "pack" else f"approved-{name.replace('-', '_')}.png"
            destination.write(work / "original" / src, prefix + f"source/editable-art/{name}.png")
        destination.writestr(prefix + "SOURCE-NOTES.md",
                             "Original Beta 1: edit source/design.json in the offline editor. "
                             "The artwork masters are PNG crops of the approved raster references; "
                             "a layered industrial-branding SVG is not included.\n")


def write_collection(destination, packs, work):
    catalog = presets()
    if set(packs) != {key for key, _ in catalog}:
        raise ValueError("Editable packs must cover every advertised preset")
    with ZipFile(destination, "w", compression=ZIP_DEFLATED) as bundle:
        bundle.writestr("visual-editor.html", editor_html())
        bundle.write(ROOT / "docs" / "BRANDING.md", "ARTWORK-PROVENANCE.md")
        bundle.write(HERE / "README.md", "THEME-REFERENCE.md")
        bundle.write(ROOT / "simulator" / "theme-catalog.js", "theme-catalog.js")
        for key, label in catalog:
            if key != "original":
                asset = f"theme-{key}.js"
                bundle.write(ROOT / "simulator" / asset, asset)
            remaster_members(bundle, packs[key], key, work)
        listing = "\n".join(f"- {label}: `packs/{key}/`" for key, label in catalog)
        bundle.writestr("START-HERE.md", f"""# ProtonLink editable theme packs

Unzip the entire download and open `visual-editor.html` in Chrome or Edge.
No server, ProtonLink checkout or equipment is needed to edit. To remix an
existing theme, use **Open project** and select its `source/design.json`.
Use **Save project** to make a working copy. **Artwork preset** is a fast
way to preview the factory versions without changing your imported project.

{listing}

Open each pack's `preview-sheet.png` for a screen overview, `manifest.json`
for asset names, and `source/editable-art/` for its artwork. The alternates
include SVG masters and, where needed, layered raster references. Original
Beta 1 uses editable project layers and raster artwork, not a layered logo SVG.
Audio Options has a separate master; export an updated copy to
`source/artwork/audio-options.png` for the build step.

Keep all artwork at 410 × 502 px and preserve control IDs, geometry and holds.
Use **Replace screen art** to import a revised PNG, JPEG or WebP. A render of the
theme does not include the live status or telemetry drawn by the controller.
See THEME-REFERENCE.md for exporting artwork into a checkout, and
ARTWORK-PROVENANCE.md before redistributing. This is artwork, not firmware.
""")


def verify_downloads(browser, out, work):
    """Exercise the extracted entry points without HTTP or GPStar hardware."""
    checks = {
        TEMPLATE_ZIP: ("source/design.json",),
        COLLECTION_ZIP: tuple(f"packs/{key}/source/design.json" for key, _ in presets()),
    }
    good = work / "replacement.png"
    bad = work / "wrong-size.png"
    Image.new("RGB", (410, 502), "#182829").save(good)
    Image.new("RGB", (409, 502), "#182829").save(bad)
    for name, projects in checks.items():
        unpacked = work / Path(name).stem
        with ZipFile(out / name) as archive:
            assert archive.testzip() is None
            assert len(set(archive.namelist())) == len(archive.namelist())
            archive.extractall(unpacked)
        page = browser.new_page()
        failed, network = [], []
        page.on("pageerror", lambda error: failed.append(str(error)))
        page.on("request", lambda request: network.append(request.url)
                if request.url.startswith(("http:", "https:")) else None)
        page.goto((unpacked / "visual-editor.html").as_uri())
        if name == COLLECTION_ZIP:
            for key, _ in presets()[1:]:
                page.locator("#editor-theme").select_option(key)
                expect(page.locator("#notice")).to_contain_text("Artwork switched.")
                expect(page.locator("#editor-theme")).to_have_value(key)
        else:
            assert page.evaluate("Boolean(project.themeArt?.pack)")
        for project in projects:
            page.locator("#file").set_input_files(unpacked / project)
            expect(page.locator("#notice")).to_contain_text("Project loaded.")
            with page.expect_download() as event:
                page.get_by_role("button", name="Save project", exact=True).click()
            assert json.loads(Path(event.value.path()).read_text())["width"] == 410
        # Exercise the actual artwork import control, then ensure the draft survives Save.
        page.get_by_role("button", name="Pack", exact=True).first.click()
        page.locator("#theme-art-file").set_input_files(bad)
        expect(page.locator("#notice")).to_have_text("Screen artwork must be exactly 410 × 502 pixels.")
        page.locator("#theme-art-file").set_input_files(good)
        expect(page.locator("#notice")).to_contain_text("Artwork replaced for Pack.")
        with page.expect_download() as event:
            page.get_by_role("button", name="Save project", exact=True).click()
        assert json.loads(Path(event.value.path()).read_text())["themeArt"]["pack"].startswith("data:image/png;base64,")
        page.close()
        assert not failed, failed
        assert not network, network


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--chromium", help="Use an installed Chromium executable")
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    design = json.loads((HERE / "design.json").read_text(encoding="utf-8"))
    with TemporaryDirectory(prefix="protonlink-themes-") as directory, sync_playwright() as pw:
        work = Path(directory)
        packs = {"original": original_pack(work, args.chromium)}
        browser = pw.chromium.launch(headless=True, executable_path=args.chromium)
        retro_art = renderer(browser)
        for theme in RETRO + EARLY + (TEMPLATE,):
            art = retro_art if theme in RETRO else neutral_art if theme == TEMPLATE else None
            packs[theme.name] = package_one(theme, work, browser, args.chromium, design, artwork=art)
        packs[TEMPLATE.name] = package_template(packs[TEMPLATE.name], work / TEMPLATE.name / "approved-assets.js",
                                                out / TEMPLATE_ZIP)
        write_collection(out / COLLECTION_ZIP, packs, work)
        verify_downloads(browser, out, work)
        browser.close()
    print(out / TEMPLATE_ZIP, out / COLLECTION_ZIP, sep="\n")


if __name__ == "__main__":
    main()
