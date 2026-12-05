# Watch fonts

The watch uses IBM Plex Mono Medium. The browser simulator uses the system
fonts named by `ui-monospace` and canvas `monospace`, which vary by device. The source and
license are available in [Google Fonts](https://github.com/google/fonts/tree/main/ofl/ibmplexmono).
We use `lv_font_conv` 1.5.3 to convert only the characters the watch needs.
The LVGL files use 4 bits per pixel, without compression or kerning. The command and glyph list for each
subset appear at the top of its generated C file.

Montserrat remains available for interface icons, proportional labels, and
fallback glyphs.

See the bundled [SIL Open Font License](OFL.txt) for redistribution terms.
After changing a character set, check the watch display for clipped or hard-to-read text.
