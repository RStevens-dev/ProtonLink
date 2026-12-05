# ProtonLink licensing and attribution decision

**Proposed, not adopted.** This page records the inventory and the decision
needed in [#46](https://github.com/RStevens-dev/ProtonLink/issues/46). It
does not grant permission to reuse any ProtonLink code, artwork, or marks.
ProtonLink is an independent fan project, not an official GPStar,
Ghostbusters, Microsoft, or Casio product.

## Recommended decision

Adopt the [MIT License](https://opensource.org/license/mit) for original
ProtonLink software and its associated technical documentation **after**
confirming who can authorize that grant. Separately adopt
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for an explicit
list of cleared original theme/design assets. That gives builders a simple
route to edit and share styles while retaining credit. Use a separate
asset manifest instead of a blanket repository or ZIP license. A generated
PNG, sprite, proof sheet, browser module, or firmware image can contain
material from multiple sources.

First candidates for review: the neutral Creator Template and the
procedurally drawn Transit Dispatch, Cryogenic Response, and Containment
Forge themes. Do not promise that every existing pack is cleared. In
particular, review the Ghostbusters ’95 name, text and red-slash ghost
sprite. Review Slimed Style against the Beta 1 base art it embeds, and
check Digital Field ’84 for any marks or copied elements. Visual inspiration
and a lack of branding in an upstream input do not replace provenance.
Leave the ProtonLink brand masters and third-party marks out of the general
theme grant unless explicitly cleared for the intended use. License terms
for dependencies stay separate.

**Owner decision needed:** approve or change the two proposed licenses;
provide the legal copyright/credit name and covered years; approve the
exact code and art paths to include; and decide whether to clear, replace,
or omit unresolved references in redistributed packs. Record the decision
in #46 before adding license files or public reuse language.

## What exists in the repository

| Material | Evidence and current status |
| --- | --- |
| ProtonLink code and technical documentation | The README says the project license has not been selected. Confirm contributor authority and record exceptions before applying MIT. |
| Approved Beta 1 layout, documentation screenshot and generated artwork | The [artwork pipeline](ASSET_DRIVEN_UI.md) names the editable `tools/visual-editor/design.json`, separate `tools/visual-editor/artwork/audio-options.png`, and browser export `simulator/approved-assets.js`. The repository also contains `docs/images/industrial-control.jpg`. Check original sources, creator credits and embedded images before granting reuse. |
| Alternate artwork and template | The [original themes](../tools/visual-editor/ALTERNATE_THEMES.md), [retro themes](../tools/visual-editor/REQUESTED_STYLES.md), and [creator template](../tools/visual-editor/CREATOR_TEMPLATE.md) describe the checked-in generators and assets. `build_requested_styles.py` draws the no-ghost sprite and adds Ghostbusters text, and Slimed Style sources Beta 1 imagery. A locally generated sprite is not on that basis alone cleared for third-party branding. Proof sheets and bundles should follow the same asset-by-asset review. |
| ProtonLink brand master | [Branding provenance](BRANDING.md) names the owner-selected PNG and Inkscape SVG, neither tracked in the reviewed checkout. The documented ambientCG and Poly Haven input materials are covered by their respective [ambientCG asset license](https://docs.ambientcg.com/license/) and [Poly Haven asset license](https://polyhaven.com/license/), which identify CC0 assets. Keep those exact input credits; verify other layers and do not describe the composite logo as CC0. |
| GPStar interface | [GPStar Core Source](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/main/LICENSE) carries GPL-3.0. ProtonLink documents and tests the network interface and the checked-in [status fixtures](../tests/fixtures/); the project README says it does not vendor GPStar firmware. Record the source of fixtures and any copied upstream text or code before applying a ProtonLink license. Manufacturer hardware photos in the setup guide are linked, not bundled. Do not infer permission for GPStar firmware, logos, diagrams, photos or sound files from ProtonLink's license. |
| Typography | The firmware checks in generated IBM Plex Mono subsets and the [SIL OFL 1.1 notice](../firmware/main/fonts/OFL.txt), also in [Google Fonts' upstream copy](https://github.com/google/fonts/blob/main/ofl/ibmplexmono/OFL.txt). Keep the full notice with native redistributions and review reserved-name terms before sharing modified standalone font files. Check the actual rendering sources for any additional fonts before bundling them. |
| Browser flasher | [Pinned dependency metadata](../flasher/package-lock.json) and [bundled notices](../flasher/vendor/licenses/) identify esptool-js 0.7.1 (Apache-2.0), JSZip 3.10.1 (MIT or GPL-3.0-or-later), @noble/hashes 1.8.0 and atob-lite 2.0.0 (MIT), and pako 2.2.0 (MIT and Zlib, as stated by its distribution header). The code includes a JSZip distribution that also embeds pako; keep both dependency provenance and notice coverage, rather than assuming the top-level package list is exhaustive. See [the generated notice](../flasher/vendor/usb.js.LEGAL.txt). |
| Native dependency notices | The desktop build pins [SDL2 2.32.10](https://github.com/libsdl-org/SDL/blob/release-2.32.10/LICENSE.txt), [cJSON 1.7.19](https://github.com/DaveGamble/cJSON/blob/v1.7.19/LICENSE), and [LVGL 9.5.0](https://github.com/lvgl/lvgl/blob/v9.5.0/LICENCE.txt); its CI ZIP copies these texts and the Plex notice. The watch build uses [ESP-IDF 5.4.3](https://github.com/espressif/esp-idf/blob/v5.4.3/LICENSE), LVGL, and the [Waveshare BSP](https://components.espressif.com/components/waveshare/esp32_s3_touch_amoled_2_06). Review the exact lock/build outputs and their transitive components. New watch builds include the Plex notice plus a `THIRD-PARTY-NOTICES.txt` collected from exact ESP-IDF, its cJSON component, LVGL, and detected package-root notices in resolved managed components. Components with no collected notice are marked for review. This is not a full link-time dependency inventory, and it does not audit all prebuilt libraries, nested notices or separate toolchain distributions. The board example repository's license does not substitute for verifying the exact BSP and driver archives used. |

## Release and contribution checks

1. For each included asset or dependency, record its path, title, creator
   and attribution parties, source URL or pinned revision, terms or written
   permission, modifications, and which ZIPs/pages ship it. For art, carry
   the same entry from the editable source to its proof sheets and generated
   output. Include the requested credit, license link, retained notices,
   and changes where applicable.
2. Include relevant notice files **inside** each Watch, Mac, Visual Editor,
   Creator Template, full artwork pack, and flasher distribution, as
   applicable. Check extracted ZIPs against the exact dependency inventory
   and artwork manifest; a link back to this decision page is not a
   substitute for including required license text.
3. For contributed art, ask submitters to identify what they made, what
   they reused, applicable terms, and the specific files they can
   contribute under an adopted license. Do not presume a contribution
   clears logos, brand names, textures, or embedded layers. Replace, omit,
   or obtain permission for unresolved files before advertising them as
   remixable or republishing them in a newly licensed bundle.
4. Report a provenance gap via [GitHub Issues](https://github.com/RStevens-dev/ProtonLink/issues)
   with the file or ZIP path, release or commit, suspected original source,
   and what credit/permission is missing. Don't attach a disputed file or
   post private permission correspondence; note if private follow-up is needed.

Keep #46 open until the owner decision, file-by-file scope, required notice
updates, and archive verification are recorded. This inventory documents
what was found, not a legal opinion or a certification of current releases.
