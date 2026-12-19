#!/bin/sh
set -eu
CDPATH='' cd -- "$(dirname -- "$0")"
exec python3 scripts/go_live_wizard.py "$@"
