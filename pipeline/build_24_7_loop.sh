#!/usr/bin/env bash
# Generate a local 4-hour Lityfied playout master and three-rendition HLS VOD.
set -Eeuo pipefail
umask 022
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
input="$root/public/media/broadcast_clips"
output="$root/public/media"
seconds=14400
threads=2
usage() {
  cat <<'HELP'
Usage: pipeline/build_24_7_loop.sh [--input DIR] [--output DIR] [--seconds N] [--threads N]
Defaults: public/media/broadcast_clips, public/media, 14400 seconds, 2 encoder threads.
Requires FFmpeg with libx264, the AAC encoder and loudnorm, plus ffprobe and Python 3.
Use an empty output directory for rehearsal. External channel ingest is not started.
HELP
}
while (($#)); do
  case "$1" in
    --input|--output|--seconds|--threads)
      opt="$1"; shift; (($#)) || { usage >&2; exit 2; }
      case "$opt" in --input) input="$1";; --output) output="$1";; --seconds) seconds="$1";; --threads) threads="$1";; esac ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
  shift
done
[[ "$seconds" =~ ^[1-9][0-9]{0,4}$ && "$seconds" -le 86400 && "$threads" =~ ^[1-8]$ ]] ||
  { printf 'Use 1–86400 seconds and 1–8 encoder threads.\n' >&2; exit 2; }
for util in ffmpeg ffprobe python3; do command -v "$util" >/dev/null || { printf '%s is required.\n' "$util" >&2; exit 2; }; done
export LC_ALL=C
mkdir -p -- "$output/hls"
output="$(cd -- "$output" && pwd)"
if [[ -d "$input" ]]; then input="$(cd -- "$input" && pwd)"; fi
lock="$output/.build-24-7.lock"
mkdir -- "$lock" || { printf 'Another broadcast build is active, or its lock needs review: %s\n' "$lock" >&2; exit 1; }
work=''
cleanup() {
  if [[ -n "$work" ]]; then rm -rf -- "$work"; fi
  rmdir -- "$lock"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
work="$(mktemp -d "$output/.broadcast.XXXXXXXX")"
version="$(date -u +%Y%m%dT%H%M%SZ)-$(basename -- "$work" | cut -d. -f3)"
f() { ffmpeg -hide_banner -nostdin -loglevel error -y -filter_threads 1 -filter_complex_threads 1 "$@"; }

# Bash glob order is stable in the C locale, and array entries preserve spaces.
clips=()
shopt -s nullglob nocasematch
for clip in "$input"/*; do
  if [[ -f "$clip" ]]; then
    case "$clip" in *.mp4|*.mov|*.mkv|*.webm|*.m4v) clips+=("$clip");; esac
  fi
done
shopt -u nullglob nocasematch
if ((${#clips[@]}==0)); then
  for clip in "$root/public/universe/lityfied-studio-ident.mp4" "$root/public/universe/the-borrowed-door.mp4"; do
    [[ -f "$clip" ]] && clips+=("$clip")
  done
fi
((${#clips[@]})) || { printf 'No compatible clips or first-party fallback videos found.\n' >&2; exit 1; }

cd -- "$work"
: > cuts.txt
: > cuts-720.txt
: > cuts-480.txt
n=0
for clip in "${clips[@]}"; do
  absolute="$(cd -- "$(dirname -- "$clip")" && pwd)/$(basename -- "$clip")"
  [[ -n "$(ffprobe -v error -select_streams v:0 -show_entries stream=index -of csv=p=0 "$absolute")" ]] ||
    { printf 'No video stream in %s\n' "$absolute" >&2; exit 1; }
  # Bound short inputs to an exact frame/sample clock; use a finite video-stream
  # duration where available. Fall back to container duration for e.g. WebM.
  duration="$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$absolute")"
  if [[ ! "$duration" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
    duration="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$absolute")"
  fi
  read -r count samples < <(python3 - "$duration" <<'PY'
from decimal import Decimal
import sys
n = int(Decimal(sys.argv[1]) * 30)
if n < 1:
    raise SystemExit("Clip has no complete 30 fps frame")
print(n, n * 1470)
PY
)
  audio=( -map 0:a:0 )
  extra=()
  if [[ -z "$(ffprobe -v error -select_streams a:0 -show_entries stream=index -of csv=p=0 "$absolute")" ]]; then
    extra=( -f lavfi -i anullsrc=r=44100:cl=stereo )
    audio=( -map 1:a:0 )
  fi
  file="$(printf 'clip-%04d.mov' "$n")"
  printf 'Preparing clip %d: %s\n' "$((n+1))" "$(basename -- "$absolute")"
  # Limit each source to its video time; codec padding is deferred until final outputs.
  f -i "$absolute" "${extra[@]}" -map 0:v:0 "${audio[@]}" \
    -vf "fps=30:start_time=0,scale=w='max(2,trunc(min(1920,1080*dar)/2)*2)':h='max(2,trunc(min(1080,1920/dar)/2)*2)',pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,tpad=stop_mode=clone:stop=1,trim=end_frame=$count,setpts=PTS-STARTPTS,format=yuv420p" \
    -af "aresample=44100:first_pts=0,aformat=channel_layouts=stereo,apad,atrim=end_sample=$samples,asetpts=N/SR/TB" \
    -c:v libx264 -preset fast -crf 18 -threads:v "$threads" -g 60 -keyint_min 60 -sc_threshold 0 -bf 0 \
    -video_track_timescale 90000 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -c:a pcm_s16le -ar 44100 -ac 2 -map_metadata -1 -map_chapters -1 "$file"
  # Encode each rendition per source so every cut and IDR has the same timestamp.
  for dims in 1280:720 854:480; do
    h="${dims#*:}"
    lower="$h-$file"
    f -i "$file" -map 0:v -an -vf "scale=$dims:flags=lanczos,setsar=1" \
      -c:v libx264 -preset fast -crf 22 -threads:v "$threads" -g 60 -keyint_min 60 -sc_threshold 0 -bf 0 \
      -pix_fmt yuv420p -video_track_timescale 90000 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 "$lower"
    printf "file '%s'\n" "$lower" >> "cuts-$h.txt"
  done
  printf "file '%s'\n" "$file" >> cuts.txt
  n=$((n+1))
done

# Keep each source's video unchanged after the first encode. Then produce
# pre-encoded 720p and 480p renditions only once, not over the four-hour timeline.
f -f concat -safe 1 -i cuts.txt -map 0:v -map 0:a -c copy -map_metadata -1 cycle.mov
ffmpeg -hide_banner -nostdin -i cycle.mov -vn -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2> measure.log
normalizer="$(python3 - <<'PY'
import json,re
from pathlib import Path
log = Path('measure.log').read_text()
d = json.loads(re.findall(r'\{[^{}]+\}', log)[-1])
if d['input_i'] == '-inf':
    print('anull')
else:
    s = 'loudnorm=I=-14:TP=-1.5:LRA=11:linear=true'
    for k, v in [('measured_I','input_i'),('measured_TP','input_tp'),('measured_LRA','input_lra'),('measured_thresh','input_thresh'),('offset','target_offset')]:
        s += ':' + k + '=' + str(float(d[v]))
    print(s)
PY
)"
f -i cycle.mov -map 0:a -af "$normalizer,aresample=44100" -c:a pcm_s16le -ar 44100 -ac 2 cycle.wav
for h in 720 480; do
  f -f concat -safe 1 -i "cuts-$h.txt" -map 0:v -c copy "cycle-$h.mp4"
done

# Build one continuous AAC audio stream; sample-accurate PCM replay avoids
# inserting AAC encoder priming at every cycle boundary.
printf 'Encoding continuous stereo audio (%s seconds)\n' "$seconds"
f -stream_loop -1 -i cycle.wav -t "$seconds" -c:a aac -b:a 160k -ar 44100 -ac 2 loop-audio.m4a
f -stream_loop -1 -i cycle.mov -i loop-audio.m4a -map 0:v:0 -map 1:a:0 -t "$seconds" \
  -c copy -map_metadata -1 -movflags +faststart lityfied_24_7_loop.mp4
# All three video renditions share the clip-boundary and GOP keyframe lattice.
mkdir -p -- "hls-$version"/v{0,1,2}
(
  cd -- "hls-$version"
  # Use relative output paths: the variant playlists and segments remain portable.
  f -i ../lityfied_24_7_loop.mp4 -stream_loop -1 -i ../cycle-720.mp4 -stream_loop -1 -i ../cycle-480.mp4 \
    -map 0:v:0 -map 0:a:0 -map 1:v:0 -map 0:a:0 -map 2:v:0 -map 0:a:0 \
    -t "$seconds" -c copy -f hls -hls_time 6 -hls_list_size 0 -hls_playlist_type vod -hls_flags independent_segments \
    -var_stream_map 'v:0,a:0 v:1,a:1 v:2,a:2' -master_pl_name master.m3u8 \
    -hls_segment_filename 'v%v/segment-%05d.ts' 'v%v/index.m3u8'
)
# Master-last publication leaves a previous master pointing at its immutable
# segment set throughout a rerun. Retain old version directories for clients.
(
  cd -- "hls-$version"
  [[ -s master.m3u8 && -s v0/index.m3u8 && -s v1/index.m3u8 && -s v2/index.m3u8 ]]
  python3 - "$version" <<'PY' > ../live_24_7.m3u8
from pathlib import Path
import re, sys
lines = Path('master.m3u8').read_text().splitlines()
expected = ['v0/index.m3u8','v1/index.m3u8','v2/index.m3u8']
refs = [line for line in lines if line and not line.startswith('#')]
if refs != expected:
    raise SystemExit('unexpected HLS master layout')
# Validate switch alignment and advertise measured peak segment bitrate.
def segments(ref):
    d = Path(ref).parent
    media = Path(ref).read_text()
    if '#EXT-X-ENDLIST' not in media:
        raise SystemExit('HLS variant is incomplete')
    parts = re.findall(r'#EXTINF:([0-9.]+),[^\n]*\n([^\n#]+)', media)
    if not parts:
        raise SystemExit('HLS variant has no media')
    times = [float(seconds) for seconds, _ in parts]
    bitrate = max(int((d / f).stat().st_size * 8 / float(seconds)) for seconds, f in parts if float(seconds) > 0)
    return times, int(bitrate * 1.10 + 1000)
results = [segments(ref) for ref in expected]
for (other, _) in results[1:]:
    first = results[0][0]
    if len(other) != len(first) or any(abs(a-b) > 0.045 for a,b in zip(other,first)):
        raise SystemExit('HLS rendition timelines do not align')
variant = 0
for line in lines:
    if line.startswith('#EXT-X-STREAM-INF:'):
        line = re.sub(r'(?<![A-Z-])BANDWIDTH=\d+',f'BANDWIDTH={results[variant][1]}',line)
    if line in expected:
        line = sys.argv[1] + '/' + line
        variant += 1
    print(line)
PY
)
mv -- "hls-$version" "$output/hls/$version"
mv -f -- lityfied_24_7_loop.mp4 "$output/lityfied_24_7_loop.mp4"
mv -f -- live_24_7.m3u8 "$output/hls/live_24_7.m3u8"
printf 'Ready: %s/lityfied_24_7_loop.mp4\nHLS VOD: %s/hls/live_24_7.m3u8\n' "$output" "$output"
