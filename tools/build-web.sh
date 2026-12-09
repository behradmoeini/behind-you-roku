#!/bin/zsh
# Builds the web (Android TV WebView) game into android/app/src/main/assets/www/: web/ plus only the
# pictures, sounds and fonts it uses (never images/w/, the Roku word pictures). Re-runnable: wipes www first.
#   tools/build-web.sh
set -e
cd "$(dirname "$0")/.."
node tools/build-web-words.js >/dev/null
OUT=android/app/src/main/assets/www
rm -rf "$OUT"
mkdir -p "$OUT/images" "$OUT/sounds" "$OUT/fonts"
cp -R web/index.html web/css web/js web/data "$OUT/"
# pictures shown as they are (the white ones the game tints travel inside js/art.js)
cp images/bg.jpg images/card.png images/band_sheen.png images/ring_glow.png images/title_*.png "$OUT/images/"
cp sounds/correct.wav sounds/skip.wav sounds/tick.wav sounds/beep.wav sounds/go.wav sounds/buzzer.wav \
   sounds/move.wav sounds/select.wav sounds/fanfare.wav "$OUT/sounds/"
cp fonts/Vazirmatn-Bold.ttf fonts/Vazirmatn-Regular.ttf "$OUT/fonts/"
find "$OUT" -name '.DS_Store' -delete
echo "$OUT: $(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l | tr -d ' ') files"
