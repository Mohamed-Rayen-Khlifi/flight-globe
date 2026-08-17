#!/usr/bin/env bash
# One-time asset fetch: country flag SVGs.
# Run from repo root: bash scripts/fetch-assets.sh
set -euo pipefail

mkdir -p public/flags


echo "== flags =="
codes=$(curl -fsSL "https://flagcdn.com/en/codes.json" | python3 -c '
import json, sys
for code in json.load(sys.stdin):
    if "-" not in code:  # skip subdivisions like us-ca
        print(code)
')
# flag-icons (via jsdelivr) — flagcdn ships a few stroke-based SVGs that
# render blank (my, jm, ke, se, tw, ug, vu, wf)
for cc in $codes; do
  [ -s "public/flags/$cc.svg" ] || curl -fsSL -o "public/flags/$cc.svg" "https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/4x3/$cc.svg" &
  # throttle: max ~16 parallel
  while [ "$(jobs -r | wc -l)" -ge 16 ]; do wait -n; done
done
wait

echo "done: $(ls public/flags | wc -l) flags, $(ls public/textures | wc -l) textures"
