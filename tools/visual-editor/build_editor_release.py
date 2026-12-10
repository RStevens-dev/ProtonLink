#!/usr/bin/env python3
"""Build the standalone Visual Editor ZIP with locally bundled theme presets."""
import argparse
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
SIM = HERE.parents[1] / "simulator"


def editor_html(neutral_project=None):
    """Generate editable HTML for the shared editor or a neutral, single-file kit."""
    source = (HERE / "index.html").read_text(encoding="utf-8")
    for directory, prefix, name in (
        (SIM, "../../simulator/", "workshop-archive.js"),
        (SIM, "../../simulator/", "command-gates.js"),
        (HERE, "./", "layout-geometry.js"),
        (HERE, "./", "layout-controls.js"),
        (HERE, "./", "watch-preflight.js"),
    ):
        helper = f'<script src="{prefix}{name}"></script>'
        if source.count(helper) != 1:
            raise ValueError(f"Unexpected {name} script path")
        helper_source = (directory / name).read_text(encoding="utf-8")
        if "</script" in helper_source.lower():
            raise ValueError(f"{name} cannot be safely embedded")
        source = source.replace(helper, "<script>" + helper_source + "</script>")
    script = '<script src="../../simulator/theme-catalog.js"></script>'
    if source.count(script) != 1:
        raise ValueError("Unexpected theme catalog path")
    if neutral_project is None:
        return source.replace(script, '<script src="./theme-catalog.js"></script>')

    startup = "let project=starterTemplate()"
    if source.count(startup) != 1:
        raise ValueError("Unexpected project initialization")
    neutral = json.dumps(json.loads(neutral_project), separators=(",", ":")).replace("<", r"\u003c")
    source = source.replace(script, "").replace(startup, f"let project={neutral}")
    source = source.replace(">Original Beta 1</option>", ">Creator Template</option>")
    # Remove the industrial reference image. The toolkit includes neutral geometry guides.
    return re.sub(r'(<img id="reference") src="[^"]+"', r'\1', source, count=1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    catalog = (SIM / "theme-catalog.js").read_text(encoding="utf-8")
    themes = re.findall(r'\{id:"([a-z0-9-]+)", label:',catalog)
    if len(themes)<2 or "original" not in themes or len(themes)!=len(set(themes)):
        raise ValueError("Invalid visual editor theme catalog")
    assets = [SIM/"theme-catalog.js", *(SIM/f"theme-{t}.js" for t in themes if t!="original")]
    if missing := [p.name for p in assets if not p.is_file()]:
        raise ValueError("Missing bundled assets: " + ", ".join(missing))
    args.out.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(args.out,"w",compression=ZIP_DEFLATED) as archive:
        archive.writestr("visual-editor.html",editor_html())
        archive.writestr("START-HERE.md",(
            "# ProtonLink Visual Editor\n\n"
            "Unzip the whole archive, then open visual-editor.html in Chrome or Edge. "
            "Keep the theme files beside it; no server or GPStar connection is required.\n\n"
            "Use Artwork preset to switch looks. Each theme has its own draft in this browser tab. "
            "Choose Save workshop bundle for one file that keeps your source art and simulator buttons together. "
            "Choose Open project to resume from JSON or a ProtonLink review ZIP. "
            "Use Add screen, Rename screen, or Remove screen to prototype pages. "
            "You can hide or restore About and Presets; hiding stock pages affects only Editor Preview. "
            "Select a layer to resize it or change its logical geometry. Use Touch bounds and Preview state "
            "to check a prototype, and Review layout export to see what stays in the editor. "
            "Use Display field visibility and Preview rig to rehearse Gen I, Gen II and unknown rigs. "
            "For a neutral starting point, download the separate ProtonLink-Theme-Template ZIP.\n\n"
            "Load the JSON or review ZIP with Load simulator buttons to rehearse offline. "
            "From a checkout, tools/visual-editor/build_workshop_share.py bundles the Workshop and Pack proof in one ZIP. "
            "Choose Check for Watch for design issues before building. For a custom watch firmware build, choose Local watch build and run the documented local command "
            "from the ProtonLink checkout. "
            "This editor does not flash the watch or connect to equipment.\n"
        ))
        for asset in assets:
            archive.write(asset,asset.name)


if __name__ == "__main__":
    main()
