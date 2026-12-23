#!/usr/bin/env bash
# Rebuilds the bundled Lato files (src/assets/fonts) from the full Lato 2.0 webfonts.
# Keeps Basic Latin, Latin-1, Latin Extended-A and the complete Vietnamese block.
#
#   npm pack lato-font@3.0.0 && tar xzf lato-font-3.0.0.tgz     (creates ./package/)
#   pip install fonttools brotli
#   scripts/subset-fonts.sh package/fonts
set -euo pipefail
SRC="${1:?path to the fonts folder inside the lato-font package}"
OUT="$(dirname "$0")/../src/assets/fonts"
UNICODES="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0180-01B0,U+01AF-01B0,U+0300-0304,U+0306-030C,U+0323,U+0327,U+0329,U+1EA0-1EF9,U+2013-2014,U+2018-201E,U+2022,U+2026,U+20AB,U+20AC,U+2190-2193,U+2661,U+2665,U+2764"
for weight in normal bold; do
  pyftsubset "$SRC/lato-$weight/lato-$weight.woff2" --unicodes="$UNICODES" --flavor=woff2 \
    --layout-features='kern,liga,ccmp,locl,mark,mkmk,calt' --no-hinting --desubroutinize \
    --output-file="$OUT/lato-$weight.woff2"
done
ls -l "$OUT"

# Heart glyphs (U+2661, U+2665, U+2764) are missing from Lato, Cormorant and Dancing Script,
# so a tiny fallback is bundled for them. Source: DejaVu Sans (free licence, see src/assets/fonts/LICENSES.md).
DEJAVU="${DEJAVU_SANS:-/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf}"
pyftsubset "$DEJAVU" --unicodes="U+2661,U+2665,U+2764" --flavor=woff2 --no-hinting \
  --output-file="$OUT/hearts.woff2"
ls -l "$OUT/hearts.woff2"
