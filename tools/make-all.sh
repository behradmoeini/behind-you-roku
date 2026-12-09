#!/bin/zsh
# Rebuilds every generated file: art (images/), word decks (data/, images/w/, source/Ui.brs) and sounds.
set -e
cd "$(dirname "$0")/.."
node tools/make-art.js
node tools/svg2png.js >/dev/null
# flat pictures become 256-colour PNGs (a third of the size); the icon ships as JPEG
node tools/pngq.js images/title_*.png images/card.png >/dev/null
for f in icon_fhd icon_hd; do sips -s format jpeg -s formatOptions 90 images/$f.png --out images/$f.jpg >/dev/null; rm images/$f.png; done
node tools/build-words.js
python3 tools/make-sounds.py >/dev/null
node tools/mock.js
