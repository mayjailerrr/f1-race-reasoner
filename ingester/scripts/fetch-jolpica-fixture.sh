#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
  echo "usage: $0 <year> <round> <fixture-name>" >&2
  echo "example: $0 2024 1 2024_bahrain" >&2
  exit 2
fi

YEAR="$1"
ROUND="$2"
NAME="$3"
LIMIT=100
UA="f1-race-reasoner-fixture-fetch/0.1 (academic replay fixture)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="$ROOT/replay/fixtures/$NAME"
BASE="https://api.jolpi.ca/ergast/f1/$YEAR"

fetch_endpoint() {
  local endpoint="$1"
  local key="$2"
  local tmp_dir
  tmp_dir="$(mktemp -d)"
  local offset=0
  local page=0

  mkdir -p "$OUT_DIR"

  while :; do
    local url="${BASE}/${ROUND}/${endpoint}.json?limit=${LIMIT}&offset=${offset}"
    local page_file
    page_file="$(printf '%s/page-%03d.json' "$tmp_dir" "$page")"

    echo "GET $url"
    curl -fsS --retry 8 --retry-all-errors --retry-delay 2 \
      -A "$UA" \
      "$url" -o "$page_file"

    local total limit
    total="$(jq -r '.MRData.total | tonumber' "$page_file")"
    limit="$(jq -r '.MRData.limit | tonumber' "$page_file")"

    offset=$((offset + limit))
    page=$((page + 1))

    if (( offset >= total )); then
      break
    fi
    sleep 1
  done

  if [[ "$key" == "Laps" ]]; then
    jq -s '
      .[0] as $first
      | ([.[] | .MRData.RaceTable.Races[0].Laps // [] | .[]]
         | group_by(.number | tonumber)
         | map(.[0] + {
             Timings: ([.[] | .Timings[]] | unique_by(.driverId) | sort_by(.position | tonumber))
           })
         | sort_by(.number | tonumber)) as $rows
      | $first
      | .MRData.limit = "100"
      | .MRData.offset = "0"
      | .MRData.total = ($rows | length | tostring)
      | .MRData.RaceTable.Races[0].Laps = $rows
    ' "$tmp_dir"/page-*.json > "$OUT_DIR/${endpoint}.json"
  else
    jq -s --arg key "$key" '
      .[0] as $first
      | ($first.MRData.RaceTable.Races[0] // error("missing RaceTable.Races[0]")) as $race
      | (($race[$key] // [])
         + ([.[1:][] | .MRData.RaceTable.Races[0][$key] // []] | add // [])) as $rows
      | $first
      | .MRData.limit = "100"
      | .MRData.offset = "0"
      | .MRData.total = ($rows | length | tostring)
      | .MRData.RaceTable.Races[0][$key] = $rows
    ' "$tmp_dir"/page-*.json > "$OUT_DIR/${endpoint}.json"
  fi

  echo "Wrote $OUT_DIR/${endpoint}.json ($(jq -r '.MRData.total' "$OUT_DIR/${endpoint}.json") rows)"
  rm -rf "$tmp_dir"
}

fetch_endpoint results Results
fetch_endpoint laps Laps
fetch_endpoint pitstops PitStops
