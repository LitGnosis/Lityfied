#!/usr/bin/env bash
# Compatibility entry point; the 10/22 Chicago block replaces the old 11/23 block.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
exec bash "$here/setup_cron.sh" "$@"
