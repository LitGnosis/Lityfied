#!/usr/bin/env bash
# Build short candidates from a finite, rights-cleared MP4. No uploads or watermark.
set -euo pipefail
export LC_ALL=C

usage() {
  cat <<'HELP'
Usage: auto_vertical_clips.sh [options] INPUT.mp4 OUTPUT_DIR
       auto_vertical_clips.sh [options] --allow-remote https://example.com/video.mp4 OUTPUT_DIR
Options:
  --mode blur|crop     Blurred-pad full frame (default) or center crop.
  --grade cinema|off  Contrast/saturation grade (default cinema); off for faithful color.
  --length SECONDS    Integer clip length 3..60 (default 22).
  --count NUMBER      Maximum candidates 1..20 (default 3).
  --start SECONDS     Exact start for one clip; repeat for multiple planned cuts.
                      --start replaces automatic selection and --count.
  --scan-seconds N    Inspect up to N seconds for candidates (default 900, max 3600).
  --prefix NAME       Safe basename for MP4s and timestamp TSV (default clip).
  --allow-remote      Allow an explicit HTTPS progressive MP4 you are allowed to use.
  -h, --help          Show help.
The automatic mode ranks scene cuts, not speech meaning or virality. Review every edit.
Requires Bash, FFmpeg/FFprobe with libx264, and standard Unix core tools.
HELP
}

die() { printf 'auto_vertical_clips: %s\n' "$*" >&2; exit 1; }
positive_integer() { [[ "$1" =~ ^[1-9][0-9]{0,4}$ ]]; }
seconds_number() { [[ "$1" =~ ^[0-9]{1,9}([.][0-9]{1,6})?$ ]]; }

mode=blur grade=cinema length=22 count=3 scan=900 prefix=clip remote=0
starts=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --allow-remote) remote=1; shift ;;
    --mode|--grade|--length|--count|--scan-seconds|--prefix|--start)
      [[ $# -gt 1 ]] || die "missing value for $1"
      case "$1" in
        --mode) mode=$2 ;; --grade) grade=$2 ;; --length) length=$2 ;;
        --count) count=$2 ;; --scan-seconds) scan=$2 ;; --prefix) prefix=$2 ;;
        --start)
          seconds_number "$2" || die 'start must be decimal seconds (no timecode)'
          starts+=("$2")
          [[ ${#starts[@]} -le 20 ]] || die 'at most 20 --start options are allowed'
          ;;
      esac
      shift 2 ;;
    --) shift; break ;;
    -*) die "unknown option $1; see --help" ;;
    *) break ;;
  esac
done
[[ $# -eq 2 ]] || { usage >&2; exit 1; }
[[ $mode == blur || $mode == crop ]] || die 'mode must be blur or crop'
[[ $grade == cinema || $grade == off ]] || die 'grade must be cinema or off'
positive_integer "$length" && (( length >= 3 && length <= 60 )) || die 'length must be an integer 3..60'
positive_integer "$count" && (( count <= 20 )) || die 'count must be an integer 1..20'
positive_integer "$scan" && (( scan <= 3600 )) || die 'scan limit must be an integer 1..3600'
[[ $prefix =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$ ]] || die 'prefix must use letters, digits, underscores or hyphens'
for dep in ffmpeg ffprobe awk mktemp; do command -v "$dep" >/dev/null || die "$dep is required"; done

input=$1 out=$2
if [[ $input == https://* ]]; then
  (( remote )) || die 'remote video requires explicit --allow-remote'
  [[ $input =~ ^https://[^/?#]+/[^?#]*[.][mM][pP]4([?][^#]*)?$ ]] || die 'only direct HTTPS .mp4 media URLs are accepted'
  # Keep nested input protocols bounded; file access is never enabled for remote sources.
  input_opts=(-protocol_whitelist https,tls,tcp -rw_timeout 15000000)
else
  [[ $input != *://* && -f $input && -r $input ]] || die 'input must be a readable local MP4'
  [[ $input == /* ]] || input="$PWD/$input"
  input_opts=(-protocol_whitelist file)
fi
[[ $out == /* ]] || out="$PWD/$out"

probe() { ffprobe -v error "${input_opts[@]}" "$@" "$input"; }
formats=$(probe -show_entries format=format_name -of default=nw=1:nk=1) || die 'cannot open input'
[[ ,$formats, == *,mp4,* ]] || die 'source must be a finite MP4, not a live playlist'
duration=$(probe -show_entries format=duration -of default=nw=1:nk=1)
seconds_number "$duration" && awk -v d="$duration" 'BEGIN {exit !(d>=3)}' || die 'duration is missing or below 3 seconds'
video=$(probe -select_streams V:0 -show_entries stream=index,sample_aspect_ratio -of csv=p=0)
[[ -n $video ]] || die 'no moving-picture video stream found'
video_index=${video%%,*}
[[ $video_index =~ ^[0-9]+$ ]] || die 'cannot resolve video stream'
audio_index=$(probe -select_streams a:0 -show_entries stream=index -of csv=p=0)
[[ -z $audio_index || $audio_index =~ ^[0-9]+$ ]] || die 'cannot resolve audio stream'

mkdir -p -- "$out"
stage=$(mktemp -d "$out/.clipper-XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

exec_ffmpeg() { ffmpeg -nostdin -hide_banner -v error -filter_threads 2 -filter_complex_threads 2 "$@"; }
num=0
if [[ ${#starts[@]} -gt 0 ]]; then
  for at in "${starts[@]}"; do
    awk -v at="$at" -v d="$duration" 'BEGIN {exit !(at<=d-3)}' || die "start $at leaves fewer than 3 seconds"
    printf '%s\n' "$at"
  done > "$stage/starts"
else
  # Analyze scaled samples to avoid a full-resolution second render. FFmpeg still decodes the source.
  horizon=$(awk -v d="$duration" -v s="$scan" -v len="$length" 'BEGIN {if(s<len)s=len;printf "%.6f", d<s?d:s}')
  if ! exec_ffmpeg "${input_opts[@]}" -t "$horizon" -i "$input" -map "0:$video_index" -an \
      -vf "fps=4,scale=320:-2,select='gt(scene,0.12)',metadata=mode=print:file=-" -f null - \
      > "$stage/scenes"; then
    die 'source could not be analyzed; use a healthy local copy or explicit --start'
  fi
  # Rank candidate windows containing strong cuts. Enforce a three-quarter-window gap to avoid near-duplicates.
  awk -v limit="$horizon" -v len="$length" -v n="$count" '
    /pts_time:/ {split($0, a, "pts_time:"); sec=a[2]+0}
    /^lavfi.scene_score=/ {split($0,a,"="); t[++m]=sec; w[m]=a[2]+0}
    END {
      end=limit-len; if(end<0)end=0
      k=0
      for(s=0;s<end;s+=3) astart[++k]=s
      astart[++k]=end
      for(j=1;j<=k;j++)
        for(i=1;i<=m;i++) if(t[i] >= astart[j]+0.50 && t[i] < astart[j]+len-0.75)
          score[j]+=w[i]*(t[i]-astart[j]<=4?1.5:1)
      for(h=0;h<n;h++) {
        best=0
        for(j=1;j<=k;j++) if(!used[j] && (!best || score[j]>score[best])) best=j
        if(!best)break
        printf "%.6f\n", astart[best]
        for(j=1;j<=k;j++) {
          delta=astart[j]-astart[best]; if(delta<0)delta=-delta
          if(delta<len*0.75)used[j]=1
        }
      }
    }' "$stage/scenes" > "$stage/starts"
fi

# Stage all outputs first; then atomically create final names without overwriting an existing clip.
manifest="$prefix-clips.tsv"
[[ ! -e $out/$manifest && ! -L $out/$manifest ]] || die "already exists: $manifest"
printf 'filename\tstart_seconds\tduration_seconds\taudio_mode\n' > "$stage/$manifest"
while IFS= read -r at; do
  (( ++num ))
  printf -v name '%s-%03d.mp4' "$prefix" "$num"
  [[ ! -e $out/$name && ! -L $out/$name ]] || die "already exists: $name"
  span=$(awk -v d="$duration" -v s="$at" -v l="$length" 'BEGIN {r=d-s; printf "%.6f",r<l?r:l}')
  normal=none
  common=( "${input_opts[@]}" -ss "$at" -i "$input" -t "$span" )
  audio_args=(-an)
  if [[ -n $audio_index ]]; then
    # Measure the exact stereo cut, then apply linear two-pass normalization when possible.
    if ! ffmpeg -nostdin -hide_banner -v info -filter_threads 2 "${common[@]}" -map "0:$audio_index" \
      -vn -af "aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json" \
      -f null - 2> "$stage/loudnorm"; then
      die "cannot measure audio for clip $num"
    fi
    read -r mi mt ml mm mo < <(awk -F '"' '
      /"input_i"/ {i=$4} /"input_tp"/ {p=$4} /"input_lra"/ {l=$4}
      /"input_thresh"/ {t=$4} /"target_offset"/ {o=$4}
      END {print i,p,l,t,o}' "$stage/loudnorm") || die 'cannot parse loudness measurement'
    number='^-?[0-9]+([.][0-9]+)?$'
    if [[ $mi =~ $number && $mt =~ $number && $ml =~ $number && $mm =~ $number && $mo =~ $number ]]; then
      audio_filter="aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$mi:measured_TP=$mt:measured_LRA=$ml:measured_thresh=$mm:offset=$mo:linear=true"
      normal=target-minus-14-LUFS
    elif [[ $mi == -inf ]]; then
      audio_filter="aformat=channel_layouts=stereo"
      normal=silent
    else
      die 'unexpected loudness measurement'
    fi
    audio_args=(-map "0:$audio_index" -af "$audio_filter" -c:a aac -ar 48000 -ac 2 -b:a 160k)
  fi

  # Apply sample aspect ratio before portrait conversion; preserve actual scene geometry.
  base="[0:$video_index]scale=w='max(2,trunc(iw*sar/2)*2)':h=ih,setsar=1,fps=30"
  [[ $grade == off ]] || base+=",eq=contrast=1.08:saturation=1.12:brightness=-0.015"
  if [[ $mode == crop ]]; then
    # Crop at source resolution before scaling, to avoid building a ~3400px-wide intermediate.
    graph="$base,crop=w='min(iw,trunc(ih*9/16/2)*2)':h='min(ih,trunc(iw*16/9/2)*2)',scale=1080:1920,setsar=1[v]"
  else
    graph="$base,split[fg][bg];[bg]scale=270:480:force_original_aspect_ratio=increase:force_divisible_by=2,crop=270:480,boxblur=12:2,eq=brightness=-0.22:saturation=0.7,scale=1080:1920[back];[fg]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1[v]"
  fi
  printf 'Rendering %s at %ss (%ss)\n' "$name" "$at" "$span" >&2
  exec_ffmpeg "${common[@]}" -filter_complex "$graph" -map '[v]' "${audio_args[@]}" \
    -map_metadata -1 -map_chapters -1 -sn -dn -c:v libx264 -threads 4 -preset veryfast \
    -crf 21 -pix_fmt yuv420p -movflags +faststart -n "$stage/$name" || die "failed to render $name"
  info=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$stage/$name")
  [[ $info == 1080,1920 ]] || die "incorrect output geometry: $name"
  printf '%s\t%s\t%s\t%s\n' "$name" "$at" "$span" "$normal" >> "$stage/$manifest"
done < "$stage/starts"
[[ $num -gt 0 ]] || die 'no clip candidates found'
for rendered in "$stage"/"$prefix"-*.mp4; do
  ln -- "$rendered" "$out/${rendered##*/}" || die 'cannot publish without overwriting; use a new output directory'
done
ln -- "$stage/$manifest" "$out/$manifest" || die 'cannot publish manifest without overwriting'
printf 'Wrote %d clip(s). Timestamp manifest: %s/%s\n' "$num" "$out" "$manifest"
