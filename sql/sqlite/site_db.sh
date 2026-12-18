#!/usr/bin/env bash
#
# site_db.sh <site>: a new database for a site (local, dev, demo, prod) at SITE_DB. Run as `make <site>` in sql/
# (env of ../sites/.env.<site> + .env.common), or through `utils/deploy <site> <ref> sql` (server/utils/build),
# which stops the server first: a running server would go on using the deleted file.
#
#   local, dev, demo  replaced: schema, seed and fake data (FILLS_PER_YEAR=6000 make dev for more fills), and the
#                     seed photos of the CSV log entries (images/seed-photos of the repo root)
#   prod              schema and special rows only, and only if there is no database yet: an existing one is an
#                     error, whatever is in it (to start over, delete the file by hand)
#
# The first admin (id 1001) gets ADMIN_NAME, ADMIN_EMAIL and ADMIN_PW of the env (set_admin.ts; prod requires them).
# Needs sqlite3 and bun. On the VM the file is then given to www-data, the user of the server container (sudo).
# Its mode 664 lets the group vode (the db folder is setgid, see server/utils/build) use it too: SQLite gives
# the -wal and -shm files the mode of the database.

set -euo pipefail

site="${1:-}"
case "$site" in
  local|dev|demo|prod) ;;
  *) echo "usage: $0 local|dev|demo|prod" >&2; exit 1 ;;
esac
db="${SITE_DB:?SITE_DB missing: run through make <site> in sql/}"
here="$(cd "$(dirname "$0")" > /dev/null && pwd)" # > /dev/null: with CDPATH set, cd prints the folder
photos="/opt/kuplator/$site/www/photos"

mkdir -p "$(dirname "$db")"

if [ "$site" = prod ]; then
  # prod's only user at first is its admin: without a password nobody could log in
  if [ -z "${ADMIN_PW:-}" ] || [ -z "${ADMIN_EMAIL:-}" ]; then
    echo "ADMIN_EMAIL and ADMIN_PW missing from the env" >&2
    exit 1
  fi
  read -r -p "Create the production database $db? (yes/no) " yn
  [ "$yn" = yes ] || exit 0
  "$here/create_db.sh" --empty "$db"
  mkdir -p "$photos"
else
  "$here/create_db.sh" --replace "$db" ${FILLS_PER_YEAR:+"--fills-per-year=$FILLS_PER_YEAR"}
  # the seed photos of the CSV log entries: images/seed-photos of the repo root (git-ignored; utils/deploy sends
  # it), copied into the site's photos with their rows (thumbs.sql, made on the laptop by seed_thumbs.sh)
  seed="$here/../../images/seed-photos"
  if [ ! -d "$seed" ]; then
    echo "no $seed: the database has no photos" >&2
  else
    if [ "$(uname)" = Darwin ]; then
      "$here/seed_thumbs.sh" "$seed"
    fi
    if [ "$site" = local ]; then
      mkdir -p "$photos"
      rsync -rlt --exclude thumbs.sql "$seed/" "$photos/"
    else
      # the photos folder belongs to the server's user (www-data), with the group vode as the rest of the site
      sudo rsync -rlt --exclude thumbs.sql "$seed/" "$photos/"
      sudo chown -R www-data:vode "$photos"
      sudo chmod -R g+w "$photos"
    fi
    sqlite3 -bail "$db" < "$seed/thumbs.sql"
  fi
fi

# the first admin's name, email and password from the env (ADMIN_*): none of them is in git
bun "$here/set_admin.ts" "$db"

# the -wal and -shm files too, if a tool left them (macOS's sqlite3 does): made before the chmod, they are 644
files=()
for f in "$db" "$db-wal" "$db-shm"; do
  [ -e "$f" ] && files+=("$f")
done
chmod 664 "${files[@]}"
if [ "$site" != local ]; then
  sudo chown www-data "${files[@]}"
fi
echo "$db ready"
