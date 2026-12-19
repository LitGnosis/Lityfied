#!/usr/bin/env bash
# Fully offline: never creates, changes or reads production assets.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf -- "$T"' EXIT
mkdir "$T/pipeline" "$T/raw_media"
cp -- "$ROOT/pipeline/"stylize_free.{sh,py} "$T/pipeline/"
cd "$T"
export OPENBLAS_NUM_THREADS=1
ffmpeg -hide_banner -v error -f lavfi -i testsrc2=size=640x360:rate=24000/1001 -f lavfi -i sine=frequency=440 -t 1.2 -c:v libx264 -c:a aac -pix_fmt yuv420p raw_media/sample.mov
ffmpeg -hide_banner -v error -i raw_media/sample.mov -frames:v 1 raw_media/sample.png
python3 - <<'PY'
from PIL import Image,ImageDraw
i=Image.new("RGBA",(80,80),(0,0,0,0)); ImageDraw.Draw(i).ellipse((10,10,70,70),fill="#d19be8");i.save("raw_media/alpha.webp")
PY
./pipeline/stylize_free.sh --fps 15 --max-size 720 --style ink --pillow --hls
hls=$(find stylized_review -name master.m3u8 -print -quit)
test "$(grep -c RESOLUTION "$hls")" -eq 2
grep -q FRAME-RATE=15.000 "$hls"
v=$(find stylized_review -name asset.mp4 -print -quit)
./pipeline/stylize_free.sh --approve programming-teaser "$v" 'Synthetic smoke test; never deploy'
! ./pipeline/stylize_free.sh --out public/raw
! ./pipeline/stylize_free.sh --approve glowville "$v" 'Negative fixture'
python3 - <<'PY'
import json
from pathlib import Path
from PIL import Image
a=next(Path("stylized_review").glob("alpha-*/asset.webp"));assert Image.open(a).getchannel("A").getextrema()==(0,255)
m=json.loads(Path("public/media/stylized/manifest.json").read_text())
assert set(m["entries"])=={"programming-teaser"}
assert m["entries"]["programming-teaser"]["status"]=="approved"
PY
echo 'Offline stylization smoke passed.'
