#!/usr/bin/env bash
#
# seed_thumbs.sh <dir>: writes <dir>/thumbs.sql, the photos rows of the seed photos <dir>/<2 chars>/<uuid>.webp,
# each with a 64x64 thumbnail and one of the CSV log entries 1001-1004 at random. Needs ImageMagick (the laptop).
# site_db.sh runs it on the laptop; it does nothing while thumbs.sql is newer than every photo, so the log entries
# stay the same between runs. The VM uses thumbs.sql as utils/deploy sends it.

set -euo pipefail

dir="${1:?usage: $0 <seed photo folder>}"
out="$dir/thumbs.sql"
if [ -f "$out" ] && [ -z "$(find "$dir" -name '*.webp' -newer "$out")" ]; then
  exit 0
fi

ids=(1001 1002 1003 1004)
cd "$dir"
for pic in */*.webp; do
  id=${ids[$((RANDOM % 4))]}
  magick identify -format "insert into photos (name, width, height, log_id, thumbnail) values ('%f', %w, %h, " "$pic"
  echo -n "$id, 'data:image/webp;base64,"
  magick "$pic" -thumbnail '64x64^' -gravity center -extent 64x64 -format webp - | base64 | tr -d '\n'
  echo "');"
done >thumbs.sql.new
mv thumbs.sql.new thumbs.sql
echo "$out written"
