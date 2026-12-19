#!/usr/bin/env bash
set -Eeuo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp/input with spaces"
# A moderate stereo tone plus a second input with no audio exercise both paths.
ffmpeg -nostdin -v error -y -f lavfi -i 'testsrc2=s=320x240:r=30' \
  -f lavfi -i 'sine=frequency=440:sample_rate=44100' -t 4 -c:v libx264 -c:a aac \
  "$tmp/input with spaces/01 with sound.mp4"
ffmpeg -nostdin -v error -y -f lavfi -i 'testsrc2=s=480x270:r=30' \
  -t 1 -an -c:v libx264 "$tmp/input with spaces/02 no sound.mp4"
"$here/build_24_7_loop.sh" --input "$tmp/input with spaces" --output "$tmp/output" --seconds 13
ffprobe -v error -show_streams -show_format -of json "$tmp/output/lityfied_24_7_loop.mp4" > "$tmp/probe.json"
ffmpeg -nostdin -hide_banner -i "$tmp/output/lityfied_24_7_loop.mp4" -vn \
  -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2> "$tmp/loud.log"
python3 - "$tmp" <<'PY'
from pathlib import Path
import json,re,sys
d=Path(sys.argv[1])
p=json.loads((d/'probe.json').read_text())
v,a=p['streams']
assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'])==(1920,1080,'h264','yuv420p'),v
assert (a['sample_rate'],a['channels'],a['codec_name'])==('44100',2,'aac'),a
assert abs(float(p['format']['duration'])-13)<0.10,p['format']
log=(d/'loud.log').read_text()
stats=json.loads(re.findall(r'\{[^{}]+\}',log)[-1])
assert abs(float(stats['input_i'])-(-14))<=1.3, stats
master=d/'output/hls/live_24_7.m3u8'
assert master.read_text().count('#EXT-X-STREAM-INF:')==3
for ref in (s for s in master.read_text().splitlines() if s and not s.startswith('#')):
    variant=master.parent/ref
    assert variant.is_file()
    text=variant.read_text()
    assert '#EXT-X-ENDLIST' in text
    pieces=[line for line in text.splitlines() if line and not line.startswith('#')]
    assert all((variant.parent/f).stat().st_size > 0 for f in pieces)
print('13-second smoke: H.264 1080p, stereo AAC 44.1 kHz,',stats['input_i'],'LUFS, three local HLS variants with complete segments')
PY
