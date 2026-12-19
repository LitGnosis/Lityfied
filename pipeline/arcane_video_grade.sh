#!/usr/bin/env bash
# Zero-subscription, local-only Lityfied finishing. This grades existing motion; it does not animate.
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
exec python3 "$root/pipeline/arcane_video_grade.py" "$@"
