#!/usr/bin/env bash
# Compatibility alias for the existing offline, private-review stylizer.
set -euo pipefail
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
for arg in "$@"; do
 case "$arg" in --approve|--approve=*) echo 'This wrapper is review-only; use the documented approval workflow separately.' >&2; exit 2;; esac
done
exec bash "$here/stylize_free.sh" "$@"
