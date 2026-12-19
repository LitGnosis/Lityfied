#!/usr/bin/env bash
# Run against an isolated copy; the real site's public/ is never written by this test.
set -euo pipefail
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
sandbox=$(mktemp -d)
trap 'rm -rf -- "$sandbox"' EXIT
mkdir -p "$sandbox/pipeline" "$sandbox/public" "$sandbox/raw_media"
cp -- "$here"/{arcane_video_grade.sh,arcane_video_grade.py,transcode-hls.sh} "$sandbox/pipeline/"
cd "$sandbox"
grade=./pipeline/arcane_video_grade.sh
fail() {
    if "$@" >negative.log 2>&1; then
        printf 'Unexpected success: %s\n' "$*" >&2
        return 1
    fi
}
ffmpeg -nostdin -v error -f lavfi -i testsrc2=s=640x360:r=30:d=1.2 \
    -f lavfi -i sine=f=250:d=1.2 -c:v libx264 -preset ultrafast -c:a aac -shortest 'raw_media/show reel.mov'
"$grade" grade 'raw_media/show reel.mov' --on-twos
bundle=stylized_review/arcane/show-reel-twos
manifest=$(sha256sum "$bundle/review.json" | cut -d' ' -f1)
[[ $(grep -c '^#EXT-X-STREAM-INF:' "$bundle/hls/master.m3u8") == 3 ]]
[[ $(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$bundle/grade.mp4") == 24/1 ]]
[[ $(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$bundle/grade.mp4") == aac ]]
fail "$grade" grade 'raw_media/show reel.mov' --output public/leak
fail "$grade" grade 'raw_media/show reel.mov' --on-twos
fail "$grade" grade 'https://example.invalid/remote.mov'
fail "$grade" stage-reviewed "$bundle" broken --review-sha256 "$(printf '%064d' 0)" --receipt 'Synthetic smoke fixture'
[[ ! -e public/media/arcane/broken ]]
"$grade" stage-reviewed "$bundle" synthetic-smoke --review-sha256 "$manifest" --receipt 'Synthetic smoke fixture only'
cmp "$bundle/grade.mp4" public/media/arcane/synthetic-smoke/grade.mp4
cmp "$bundle/hls/master.m3u8" public/media/arcane/synthetic-smoke/hls/master.m3u8
fail "$grade" stage-reviewed "$bundle" synthetic-smoke --review-sha256 "$manifest" --receipt 'Synthetic smoke fixture'
cp -a -- "$bundle" forged
python3 - <<'PYSMOKE'
import hashlib, json
from pathlib import Path
d = Path("forged")
master = d / "hls/master.m3u8"
master.write_text(master.read_text().replace("v0/index.m3u8", "https://example.invalid/stream.m3u8"))
m = d / "review.json"
body = json.loads(m.read_text())
body["files_sha256"]["hls/master.m3u8"] = hashlib.sha256(master.read_bytes()).hexdigest()
m.write_text(json.dumps(body))
PYSMOKE
forged_manifest=$(sha256sum forged/review.json | cut -d' ' -f1)
fail "$grade" stage-reviewed forged forged --review-sha256 "$forged_manifest" --receipt 'Synthetic smoke fixture'
[[ ! -e public/media/arcane/forged ]]
printf 'mutated' >> "$bundle/hls/v0/seg-00000.ts"
fail "$grade" stage-reviewed "$bundle" mutated --review-sha256 "$manifest" --receipt 'Synthetic smoke fixture'
[[ ! -e public/media/arcane/mutated ]]
ffmpeg -nostdin -v error -f lavfi -i testsrc2=s=320x180:r=25:d=0.56 -c:v libx264 -preset ultrafast raw_media/silent.mp4
"$grade" grade raw_media/silent.mp4 --mp4-only
silent=stylized_review/arcane/silent-graded/grade.mp4
[[ -z $(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$silent") ]]
[[ $(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$silent") == 25/1 ]]
[[ ! -e stylized_review/arcane/silent-graded/hls ]]
ffmpeg -nostdin -v error -f lavfi -i testsrc2=s=426x240:r=25:d=0.56 -c:v libx264 -preset ultrafast raw_media/silent-adaptive.mov
"$grade" grade raw_media/silent-adaptive.mov
hls=stylized_review/arcane/silent-adaptive-graded/hls
[[ $(grep -c '^#EXT-X-STREAM-INF:' "$hls/master.m3u8") == 2 ]]
[[ $(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$hls/v1/seg-00000.ts" | head -1) == aac ]]
echo 'PASS: 3-rung HLS, 24 fps on twos, audio preservation, silent native cadence, exact staging, and rejection guards.'
