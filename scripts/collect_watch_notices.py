"""Collect notices from the SDK and managed components used for a watch build."""

import argparse
import re
from pathlib import Path

NOTICE_NAME = re.compile(r"(?:licen[cs]e|copying|notice)(?:[._-].*)?", re.IGNORECASE)
REQUIRED = (
    ("ESP-IDF", "idf", "LICENSE"),
    ("cJSON (ESP-IDF component)", "idf", "components/json/cJSON/LICENSE"),
    ("LVGL", "managed", "lvgl__lvgl/LICENCE.txt"),
)


def collect(idf: Path, managed: Path) -> str:
    roots = {"idf": idf, "managed": managed}
    sections = [
        "ProtonLink watch firmware: third-party notices",
        "These texts accompany the build; they do not license ProtonLink code, artwork, or marks.",
        "The IBM Plex Mono notice is in IBM-Plex-OFL.txt.",
        "Notices below come from the ESP-IDF tree and managed components used to build this image.",
        "This file is a notice collection, not a full list of linked dependencies.",
    ]
    included = set()
    missing = []
    for display, root, relative in REQUIRED:
        path = roots[root] / relative
        if not path.is_file() or path.stat().st_size == 0:
            raise ValueError(f"Missing or empty notice for {display}: {relative}")
        sections.extend((f"=== {display} ({relative}) ===", path.read_text(encoding="utf-8").rstrip()))
        included.add(path)

    # ESP-IDF Component Manager extracts each managed package into its own
    # directory. Copy package-root license and notice texts, not build files,
    # sources, nested examples, or paths from package-supplied manifests.
    for component in sorted(managed.iterdir()):
        if not component.is_dir() or component.is_symlink():
            continue
        notices = [
            path for path in sorted(component.iterdir())
            if NOTICE_NAME.fullmatch(path.name) and path.is_file() and not path.is_symlink()
            and path.stat().st_size > 0
        ]
        if not notices:
            missing.append(component.name)
        for path in notices:
            if path in included:
                continue
            relative = path.relative_to(managed).as_posix()
            sections.extend((f"=== Managed component ({relative}) ===",
                             path.read_text(encoding="utf-8").rstrip()))

    if missing:
        sections.extend((
            "=== Review needed ===",
            "No package-root notice file was collected for: " + ", ".join(missing),
            "Check the exact package and upstream terms; absence is not a license conclusion.",
        ))
    return "\n\n".join(sections) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--idf", type=Path, required=True)
    parser.add_argument("--managed", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        args.out.unlink(missing_ok=True)
        args.out.write_text(collect(args.idf, args.managed), encoding="utf-8")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Watch notice collection failed: {exc}\n")


if __name__ == "__main__":
    main()
