# Licensing and credits

**The owner has chosen not to apply a project license.** Existing third-party licenses and notices still apply. ProtonLink is an independent fan project, not an official GPStar or Ghostbusters product. Editable files are not a grant to redistribute someone else's artwork or marks.

## What AI generation changes

The project owner reports that the code and artwork made for ProtonLink so far were AI-generated. That does not mean every file in the repository is AI-generated: the project also uses fonts, libraries, and other third-party material.

In the United States, copyright requires human authorship. AI-generated material by itself generally does not qualify. Creative human edits or arrangement can qualify to the extent of the human contribution. Prompts alone generally do not establish authorship of the resulting output. [U.S. Copyright Office guidance](https://www.copyright.gov/newsnet/2025/1060.html)

If OpenAI was used, its [Terms of Use](https://openai.com/policies/terms-of-use/) assign whatever rights OpenAI has, if any, as between OpenAI and the user. This does not create copyright, guarantee uniqueness, or clear material owned by someone else. Check the terms for any other tools used. Rights can differ outside the United States.

## If a license is considered later

- **Original code and docs:** use [MIT](https://opensource.org/license/mit) for the rights the owner actually holds in explicitly covered files, including copyrightable human contributions if there are any. MIT does not create copyright in purely AI-generated code.
- **Cleared, unbranded artwork:** use [CC0](https://creativecommons.org/public-domain/cc0/) if the aim is to make remixing easy. CC0 gives up applicable rights the owner holds; it does not make someone else's work public domain. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) is an alternative if the owner wants credit to be a license condition where the owner has rights. Neither can impose a copyright restriction on material already in the public domain. [Creative Commons guidance on AI](https://creativecommons.org/2023/08/18/understanding-cc-licenses-and-generative-ai/)
- **Keep out of any new grant:** third-party code and fonts; GPStar and Ghostbusters marks; other logos and linked manufacturer images; and any artwork with unclear sources or permissions.

Review the neutral Creator Template and unbranded alternatives first. Review Ghostbusters ’95 for its name and ghost sprite, Slimed Style for its use of the Beta 1 base, and Digital Field ’84 for third-party marks or copied elements. AI generation is not a rights clearance. No license is being applied now. If that changes, record the owner's explicit approval, included files, credits, and exclusions in [#46](https://github.com/RStevens-dev/ProtonLink/issues/46).

## Third-party material

| Material | Where to check |
| --- | --- |
| Approved watch art, screenshots, and theme sources | [Artwork guide](ASSET_DRIVEN_UI.md), [theme kit](../tools/visual-editor/README.md), and [branding credits](BRANDING.md). The layered logo master is not in the repository. |
| Original logo texture sources | [ambientCG materials](https://docs.ambientcg.com/license/) and [Poly Haven assets](https://polyhaven.com/license/) use CC0. That does not make the composite logo CC0. |
| GPStar firmware and compatibility fixtures | [GPStar Core Source license](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/main/LICENSE); [ProtonLink test fixtures](../tests/fixtures/). The GPStar firmware is not bundled. |
| IBM Plex Mono | [The font notice](../firmware/main/fonts/OFL.txt). Preserve it when redistributing the font. |
| Browser flasher | [Dependency lockfile](../flasher/package-lock.json) and [bundled notices](../flasher/vendor/licenses/). |
| Native watch and Mac apps | Keep build-matched third-party notices in the archives. New development watch packages include the IBM Plex notice and a collected notice file; a missing upstream notice still needs review. Mac packages include the notices for SDL2, cJSON, LVGL and IBM Plex. |

## Before releasing or contributing

Record the exact source, creator, terms, changes, and package for each reused asset. Keep required notices inside the archive. Don't equate visible files, GitHub access, or a successful build with permission to redistribute. Report a missing credit or unclear reuse status in [GitHub Issues](https://github.com/RStevens-dev/ProtonLink/issues) without attaching private correspondence or unapproved copies.
