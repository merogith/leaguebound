# Locally hosted fonts

The game uses Barlow Condensed at weights 500, 600 and 700, and DM Sans at weights 400, 500, 600 and 700. Latin and Latin Extended subsets are included, covering Pokémon accents and Turkish names.

Eight WOFF2 files total 164,672 bytes. DM Sans reuses variable-font files across its four weight declarations. `src/fonts.css` contains all fourteen `@font-face` declarations and points only at local `/assets/fonts/` URLs. Import that CSS and remove the Google Fonts runtime import from the main stylesheet to enable offline typography.

Both font families use the SIL Open Font License 1.1. Original license notices are retained in `barlowcondensed-OFL.txt` and `dmsans-OFL.txt`. `manifest.json` records downloaded source URLs, pinned license-source revisions, SHA-256 checksums, byte sizes and validation results. `google-fonts-source.css` preserves the downloaded upstream stylesheet as provenance; it is not intended as a runtime stylesheet.

Reproduction: run `python scripts/fonts-download.py`. It downloads from Google Fonts and the official `google/fonts` repository without installing fonts on the computer.
