#!/usr/bin/env python3
"""Build the standalone Visual Editor ZIP with locally bundled theme presets."""
import argparse
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
SIM = HERE.parents[1] / "simulator"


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
    source = (HERE / "index.html").read_text(encoding="utf-8")
    checkout_path = 'src="../../simulator/theme-catalog.js"'
    if source.count(checkout_path)!=1:
        raise ValueError("Unexpected theme catalog path")
    args.out.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(args.out,"w",compression=ZIP_DEFLATED) as archive:
        archive.writestr("visual-editor.html",source.replace(checkout_path,'src="./theme-catalog.js"'))
        archive.writestr("START-HERE.md",(
            "# ProtonLink Visual Editor\n\n"
            "Unzip the whole archive, then open visual-editor.html in Chrome or Edge. "
            "Keep the theme files beside it; no server or GPStar connection is required.\n\n"
            "Use Artwork preset to switch looks. Each theme has its own draft in this browser tab. "
            "Use Save project before closing the tab, then Open project to resume later. "
            "Use Creator Template for a neutral starting point.\n\n"
            "For simulator and native exports, use the visual exporter from the ProtonLink checkout. "
            "This editor does not flash the watch or connect to equipment.\n"
        ))
        for asset in assets:
            archive.write(asset,asset.name)


if __name__ == "__main__":
    main()
