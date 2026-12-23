# Font licences

All fonts are free to use and to redistribute, including inside a deployed website.

| Font | Used for | Licence |
| --- | --- | --- |
| Lato 2.0 (subset to Latin and Vietnamese) | Body text | SIL Open Font License 1.1, https://openfontlicense.org |
| Cormorant Garamond (via `@fontsource/cormorant-garamond`) | Headings | SIL Open Font License 1.1 |
| Dancing Script (via `@fontsource/dancing-script`) | Handwritten text | SIL Open Font License 1.1 |
| DejaVu Sans (three heart glyphs only) | Fallback for ♡ ♥ ❤ | Bitstream Vera / DejaVu free licence, https://dejavu-fonts.github.io/License.html |

Lato is bundled from the Lato 2.0 release rather than loaded from Google Fonts because
the Google Fonts build of Lato has no Vietnamese letters with stacked marks (ậ, ề, ữ and others).
`scripts/subset-fonts.sh` rebuilds these files.
