#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
python_bin=$(command -v python3)
input=${1:---print}
[[ "$input" == "--print" || "$input" == "--install" ]] || { echo 'Use --print or --install'; exit 2; }
[[ "$here" != *"'"* && "$here" != *"%"* && "$python_bin" != *"'"* && "$python_bin" != *"%"* ]] ||
  { echo 'Use a checkout path without quote or percent characters.'; exit 2; }
start='# BEGIN LITYFIED PRIVATE LEAD ENGINE'
stop='# END LITYFIED PRIVATE LEAD ENGINE'
block=$(printf '%s\n0 11 * * * umask 077; %s %s --slot 11AM_CST >/dev/null 2>&1\n0 23 * * * umask 077; %s %s --slot 11PM_CST >/dev/null 2>&1\n%s\n' "$start" "'$python_bin'" "'$here/global_lead_engine.py'" "'$python_bin'" "'$here/global_lead_engine.py'" "$stop")
if [[ "$input" == "--print" ]]; then printf '%s\n' "$block"; exit; fi
system_tz=$(python3 -c 'from pathlib import Path; z=Path("/etc/localtime").resolve(); t=Path("/etc/timezone"); print(str(z).split("zoneinfo/")[-1] if "zoneinfo/" in str(z) else t.read_text().strip() if t.is_file() else "")')
[[ "$system_tz" == "America/Chicago" ]] || { echo 'Host cron timezone must be America/Chicago. Existing jobs unchanged.'; exit 2; }
umask 077
old=$(mktemp); new=$(mktemp); diag=$(mktemp)
trap 'rm -f "$old" "$new" "$diag"' EXIT
if ! LC_ALL=C crontab -l >"$old" 2>"$diag"; then grep -qi '^no crontab' "$diag" || { cat "$diag" >&2; exit 2; }; fi
awk -v a="$start" -v b="$stop" '$0==a{skip=1;next}$0==b{skip=0;next}!skip{print}END{if(skip)exit 2}' "$old" >"$new"
printf '%s\n' "$block" >>"$new"
crontab "$new"
echo 'Installed private Chicago-time lead cron. No automatic mail.'
