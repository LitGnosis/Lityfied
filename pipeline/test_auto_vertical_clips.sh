#!/usr/bin/env bash
# Smoke-test with synthetic non-copyrighted source; never touches production media.
set -euo pipefail
export LC_ALL=C
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
clipper="$here/auto_vertical_clips.sh"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/vertical-clipper-test.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
measure() { ffprobe -v error "$@"; }

# Hard cut at 4 s, 440 Hz quiet test audio. Include spaces in paths.
ffmpeg -nostdin -v error -f lavfi -i 'color=c=darkblue:s=640x360:r=30:d=4' \
  -f lavfi -i 'color=c=orange:s=640x360:r=30:d=6' \
  -f lavfi -i 'sine=f=440:r=48000:d=10' \
  -filter_complex '[0:v][1:v]concat=n=2:v=1:a=0[v];[2:a]volume=0.5[a]' \
  -map '[v]' -map '[a]' -c:v libx264 -threads 3 -pix_fmt yuv420p -c:a aac "$tmp/source file.mp4"
"$clipper" --length 6 --count 1 "$tmp/source file.mp4" "$tmp/auto blur"
test "$(measure -select_streams v:0 -show_entries stream=width,height,pix_fmt -of csv=p=0 "$tmp/auto blur/clip-001.mp4")" = '1080,1920,yuv420p'
test "$(measure -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$tmp/auto blur/clip-001.mp4")" = aac
test "$(wc -l < "$tmp/auto blur/clip-clips.tsv" | tr -d ' ')" = 2
# Lossy AAC is allowed +/- 1 LU relative to the target on the synthetic mastered tone.
ffmpeg -nostdin -hide_banner -v info -i "$tmp/auto blur/clip-001.mp4" -vn \
  -af 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json' -f null - 2> "$tmp/output.measure"
awk -F '"' '/"input_i"/ {i=$4} END {exit !(i>=-15 && i<=-13)}' "$tmp/output.measure"
if "$clipper" --length 6 --count 1 "$tmp/source file.mp4" "$tmp/auto blur"; then
  echo 'Unexpected clobber of existing output' >&2; exit 1
fi
"$clipper" --length 4 --start 5.25 --mode crop --grade off --prefix hand "$tmp/source file.mp4" "$tmp/crop"
test "$(measure -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$tmp/crop/hand-001.mp4")" = '1080,1920'
awk -F '\t' 'NR==2 {exit !($2==5.25 && $3==4)}' "$tmp/crop/hand-clips.tsv"

ffmpeg -nostdin -v error -i "$tmp/source file.mp4" -map 0:v:0 -c copy "$tmp/noaudio.mp4"
"$clipper" --length 4 --start 0 "$tmp/noaudio.mp4" "$tmp/noaudio"
test -z "$(measure -select_streams a -show_entries stream=index -of csv=p=0 "$tmp/noaudio/clip-001.mp4")"
grep -q 'none$' "$tmp/noaudio/clip-clips.tsv"

ffmpeg -nostdin -v error -i "$tmp/noaudio.mp4" -f lavfi -i 'anullsrc=r=48000:cl=stereo' \
  -t 5 -c:v copy -c:a aac "$tmp/silence.mp4"
"$clipper" --length 4 --start 0 "$tmp/silence.mp4" "$tmp/silence"
grep -q 'silent$' "$tmp/silence/clip-clips.tsv"

if "$clipper" --length 060 --start 0 "$tmp/source file.mp4" "$tmp/invalid"; then exit 1; fi
if "$clipper" --start 9 "$tmp/source file.mp4" "$tmp/outside"; then exit 1; fi
if "$clipper" https://example.com/test.mp4 "$tmp/remote"; then exit 1; fi
printf 'Vertical clipper smoke checks passed.\n'
