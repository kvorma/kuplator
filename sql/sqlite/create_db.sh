#!/usr/bin/env bash
#
# create_db.sh [--replace] [--empty] <db file> [seed.ts options]: a new SQLite database from the *.sql files of this
# folder, in name order, then the seed and fake data of seed.ts (options such as --csv-only or --fills-per-year=N go
# to it). --empty leaves the seed data out, as for prod. An existing file is an error, unless --replace: then it is
# deleted first, with all its data.
#
# Needs the sqlite3 command line tool and bun.

set -euo pipefail

usage="usage: $0 [--replace] [--empty] <db file> [seed.ts options]"
here="$(cd "$(dirname "$0")" > /dev/null && pwd)" # > /dev/null: with CDPATH set, cd prints the folder
replace=false
empty=false
while [ $# -gt 0 ]; do
  case "$1" in
    --replace) replace=true; shift ;;
    --empty) empty=true; shift ;;
    --*) echo "$usage" >&2; exit 1 ;;
    *) break ;;
  esac
done
db="${1:?$usage}"
shift

if [ -e "$db" ]; then
  if ! $replace; then
    echo "$db exists: --replace deletes it and its data" >&2
    exit 1
  fi
  rm -f "$db" "$db-wal" "$db-shm"
fi

# >/dev/null: PRAGMA journal_mode prints the new mode
cat "$here"/[0-9]*.sql | sqlite3 -bail "$db" >/dev/null
$empty || bun "$here/seed.ts" "$db" "$@"
