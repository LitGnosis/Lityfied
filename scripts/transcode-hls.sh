#!/usr/bin/env bash
# Produce local, VOD-only H.264/AAC HLS and a progressive MP4. No upload.
set -euo pipefail
if [[ $# -ne 2 || ! -f "$1" || -e "$2" ]]; then
  echo "Usage: bash scripts/transcode-hls.sh INPUT NEW_OUTPUT_DIRECTORY" >&2; exit 2
fi
source_file="$(realpath -- "$1")"
height="$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$source_file")"
[[ "$height" =~ ^[0-9]+$ && "$height" -ge 240 ]] || { echo 'Source must contain at least 240p video.' >&2; exit 2; }
audio="$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0 "$source_file")"
mkdir -- "$2"
cd -- "$2"
common=(-nostdin -hide_banner -loglevel error -n -i "$source_file")
if [[ -n "$audio" ]]; then
  common+=(-map 0:v:0 -map 0:a:0 -c:a aac -ac 2 -ar 48000 -b:a 96k)
else
  common+=(-map 0:v:0 -an)
fi
encode=(-c:v libx264 -pix_fmt yuv420p -preset fast -r 30 -threads 2 -g 120 -keyint_min 120 -sc_threshold 0)
top=240
printf '#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n' > master.pending
for specification in 240:100:145 360:190:265 540:1200:1500 720:2200:2600 1080:4200:4950; do
  IFS=: read -r tier bitrate peak <<< "$specification"
  (( tier <= height && tier <= ${HLS_MAX_HEIGHT:-1080} )) || continue
  ffmpeg "${common[@]}" "${encode[@]}" -vf "scale=-2:$tier,setsar=1" \
    -b:v "${bitrate}k" -maxrate "${peak}k" -bufsize "$((peak*2))k" \
    -hls_time 4 -hls_playlist_type vod -hls_flags independent_segments \
    -hls_segment_type fmp4 -hls_fmp4_init_filename "${tier}p-init.mp4" -hls_segment_filename "${tier}p-%05d.m4s" "${tier}p.m3u8"
  resolution="$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "${tier}p.m3u8" | head -n1)"
  printf '#EXT-X-STREAM-INF:BANDWIDTH=%s,AVERAGE-BANDWIDTH=%s,RESOLUTION=%s,FRAME-RATE=30.000\n%sp.m3u8\n' "$(((peak+180)*1000))" "$(((bitrate+120)*1000))" "$resolution" "$tier" >> master.pending
  top="$tier"
done
ffmpeg "${common[@]}" "${encode[@]}" -vf "scale=-2:$top,setsar=1" -crf 21 -movflags +faststart fallback.mp4
mv -- master.pending master.m3u8
