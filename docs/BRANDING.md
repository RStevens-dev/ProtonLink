# ProtonLink branding and artwork sources

The final owner-approved design is a rectangular steel enclosure with an
off-center yellow cable, a caged red-orange beacon, white **PROTON** and red
**LINK** lettering, and black-and-yellow diagonal stripes. It supersedes the
earlier drafts.

Use the owner's final PNG for previews and the Inkscape SVG for edits. The
expected paths are `assets/branding/ProtonLink.png` and
`assets/branding/ProtonLink.svg`. The originals aren't tracked on `main`.
Use the approved watch artwork for the interface rather than substituting an
unrelated logo for the missing masters.

The master SVG is about 29 MB and contains embedded textures. Don't flatten
or rewrite it. Keep the three top weathering groups separate so their
visibility and opacity can be adjusted in Inkscape's **Layers and Objects**
(**Ctrl+Shift+L**). The clean base should still look finished with all three
groups hidden.

The design used four CC0 material sources: [ambientCG Metal012](https://ambientcg.com/view?id=Metal012),
[Poly Haven Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate),
[Poly Haven Metal Plate 02](https://polyhaven.com/a/metal_plate_02), and
[Poly Haven Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02).
Keep these source credits. If the materials are embedded, there's no need to
add the raw texture archives to the repository. The materials' CC0 status
doesn't license the assembled branding; that remains the owner's decision.

For the watch, measure the available RAM and flash, then export a separate
logo at the native display size. Don't embed the full SVG in firmware.

See the [watch artwork workflow](https://github.com/RStevens-dev/ProtonLink/blob/dev/docs/ASSET_DRIVEN_UI.md)
and [visual guidelines](https://github.com/RStevens-dev/ProtonLink/blob/dev/docs/VISUALS.md).
