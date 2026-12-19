#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
for dep in python3 ffmpeg ffprobe; do command -v "$dep" >/dev/null || { echo "Missing $dep. See pipeline/README.md." >&2; exit 2; }; done
exec python3 "$ROOT/pipeline/stylize_free.py" --workspace "$ROOT" "$@"
