#!/usr/bin/env bash
# Local MPEG-TS HLS VOD. Existing fMP4 workflow is untouched.
set -euo pipefail
[[ $# == 2 ]] || { printf 'Usage: %s INPUT_FILE NEW_OUTPUT_DIRECTORY\n' "$0" >&2; exit 2; }
for dep in ffmpeg ffprobe realpath mktemp; do command -v "$dep" >/dev/null || { echo "Missing $dep" >&2; exit 2; }; done
[[ -f "$1" && ! -e "$2" && ! -L "$2" ]] || { echo 'Use a local input file and fresh output directory.' >&2; exit 2; }
input=$(realpath -- "$1")
parent=$(cd -- "$(dirname -- "$2")" && pwd -P)
output=$parent/$(basename -- "$2")
stage=$(mktemp -d "$parent/.hls-ts.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
dims=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height:stream_side_data=rotation -of default=noprint_wrappers=1 "$input")
w=$(sed -n 's/^width=//p' <<<"$dims")
h=$(sed -n 's/^height=//p' <<<"$dims")
rotation=$(sed -n 's/^rotation=//p' <<<"$dims")
[[ $w =~ ^[0-9]+$ && $h =~ ^[0-9]+$ && $w -ge 2 && $h -ge 2 ]]
if [[ $rotation == 90 || $rotation == -90 || $rotation == 270 || $rotation == -270 ]]; then old=$w; w=$h; h=$old; fi
short=$((w<h?w:h))
inputs=(-i "$input")
audio='0:a:0'
if [[ -z $(ffprobe -v error -select_streams a:0 -show_entries stream=index -of csv=p=0 "$input") ]]; then inputs+=(-f lavfi -i anullsrc=r=48000:cl=stereo); audio='1:a:0'; fi
variants=()
maps=()
n=0
for tier in 1080:4300 720:2300 480:1200 360:700 240:380 144:200; do
 size=${tier%:*}; bitrate=${tier#*:}
 ((size<=short)) || continue
 long=$((size*16/9/2*2))
 box="$long:$size"; ((w>=h)) || box="$size:$long"
 maps+=(-map 0:v:0 -map "$audio" "-filter:v:$n" "scale=$box:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1" "-b:v:$n" "${bitrate}k" "-maxrate:v:$n" "$((bitrate*12/10))k" "-bufsize:v:$n" "$((bitrate*2))k")
 variants+=("v:$n,a:$n")
 n=$((n+1)); if ((n>=3)); then break; fi
done
((n>=2)) || { echo 'Source too small to make two distinct non-upscaled rungs.' >&2; exit 2; }
(cd "$stage"; ffmpeg -nostdin -hide_banner -loglevel error "${inputs[@]}" "${maps[@]}" -af apad -shortest -c:v libx264 -preset veryfast -pix_fmt yuv420p -sc_threshold 0 -force_key_frames 'expr:gte(t,n_forced*4)' -c:a aac -b:a 96k -ar 48000 -ac 2 -f hls -hls_time 4 -hls_playlist_type vod -hls_segment_type mpegts -hls_flags independent_segments -hls_segment_filename 'v%v/seg-%05d.ts' -master_pl_name master.m3u8 -var_stream_map "${variants[*]}" 'v%v/index.m3u8')
[[ -s "$stage/master.m3u8" ]]
mv -T -n -- "$stage" "$output"
[[ ! -d $stage ]] || { echo 'Output appeared during the build; not overwritten.' >&2; exit 1; }
printf 'Created local MPEG-TS HLS: %s/master.m3u8\n' "$output"
