#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
command -v ffmpeg >/dev/null || { echo 'Install FFmpeg first.' >&2; exit 127; }
command -v ffprobe >/dev/null || { echo 'Install FFprobe first.' >&2; exit 127; }
command -v python3 >/dev/null || { echo 'Install Python 3 first.' >&2; exit 127; }
exec python3 "$root/master_audiobook.py" "$@"
