#!/bin/sh
# Builds the browser version (works opened straight from a folder, music included).
# Usage: ./make_browser.sh "<output zip path>"
set -e
cd "$(dirname "$0")"
OUT="$1"; TMP=$(mktemp -d)
cp -r web "$TMP/Magical Grill Simulator"
D="$TMP/Magical Grill Simulator"
python3 - "$D" <<'PY'
import base64, sys, os
d = sys.argv[1]
TRACKS = [('serenade', 'music_spatula_serenade.mp3'), ('speedrun', 'music_spatula_speed_run.mp3'), ('triple', 'music_triple_patty.mp3'), ('cheeseburger', 'music_double_cheeseburger.mp3'), ('souffle', 'music_great_souffle.mp3')]
data = {k: base64.b64encode(open(os.path.join(d, 'assets', f), 'rb').read()).decode() for k, f in TRACKS}
with open(os.path.join(d, 'js', 'music-data.js'), 'w') as f:
    f.write('window.MGS_MUSIC_DATA = {' + ','.join('%s:"%s"' % (k, v) for k, v in data.items()) + '};\n')
p = os.path.join(d, 'index.html'); s = open(p).read()
s = s.replace('<script src="js/game.js"></script>', '<script src="js/music-data.js"></script>\n<script src="js/game.js"></script>')
open(p, 'w').write(s)
for k, f in TRACKS: os.remove(os.path.join(d, 'assets', f))
PY
rm -f "$OUT"; (cd "$TMP" && zip -qr "$OUT" "Magical Grill Simulator"); rm -rf "$TMP"
echo "built $OUT"
