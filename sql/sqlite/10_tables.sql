-- Kuplator tables. Run the files of this folder in order on an empty database file.
--
-- Conventions:
--  - STRICT tables: a value that can't be converted losslessly to the column's type (text in an INTEGER column) is
--    an error, not silently stored. A number in a TEXT column is still stored, as text
--  - timestamps are INTEGER, milliseconds since 1970 UTC (Drizzle mode 'timestamp_ms'). SQLite has no time
--    zones: anything in Finnish time (the year of a statistic, ...) is computed in the app
--  - booleans are INTEGER 0 / 1 (TRUE / FALSE are accepted as keywords)
--  - the Postgres enums are CHECK constraints, with the same names and values
--  - jsonb columns are TEXT holding JSON, checked with json_valid()
--  - ids: AUTOINCREMENT, and sqlite_sequence at the end of this file makes the first generated id 1001.
--    1 is a placeholder row, 2 - 9 other special rows, 100 - 999 club assets, 0 is never stored (in the app it
--    means 'new': CHECK (id <> 0) refuses it). Rows with explicit ids (40_special.sql) don't move the sequence below
--    1001
--  - read access mostly through the views (30_views.sql), writes to the tables
--  - a column that a view needs as never NULL is NOT NULL here: views carry no such flag, and the Drizzle views
--    list their .notNull() columns by hand
--  - no roles or grants: the app is the only user of the database file

-- Enforced per connection, not stored in the file: the app sets it again when it opens the database
PRAGMA foreign_keys = ON;
-- Stored in the file: the server and a CLI or e2e process can then read while one of them writes
PRAGMA journal_mode = WAL;

-- SCUBA compressors

CREATE TABLE compressors
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  label TEXT NOT NULL,
  model TEXT NOT NULL,
  hours INTEGER NOT NULL,
  meta TEXT,
  location TEXT NOT NULL CHECK (location IN ('kammio', 'kotona', 'varastolla', 'muualla')),
  created_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- "users table": keep small to avoid privacy issues. Users are soft deleted (whited out), except those who never
-- activated

CREATE TABLE kupleros
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  name TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  activated INTEGER NOT NULL DEFAULT FALSE CHECK (activated IN (0, 1)),
  disabled INTEGER NOT NULL DEFAULT FALSE CHECK (disabled IN (0, 1)),
  deleted INTEGER NOT NULL DEFAULT FALSE CHECK (deleted IN (0, 1)),
  role TEXT NOT NULL CHECK (role IN ('admin', 'staff', 'kuplero', 'guest', 'demo', 'nobody')),
  pw_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  expires_at INTEGER
) STRICT;

-- Unique ignoring case. SQLite's lower() only folds ASCII (Ä and ä differ here), but the app checks first and
-- more strictly (Finnish collation, accents ignored: server/src/lib/names.ts), so these are only a safety net.
-- Deleted users are whited out with unique names, they need not count.

CREATE UNIQUE INDEX kupleros_email_lower_key ON kupleros (lower(email));
CREATE UNIQUE INDEX kupleros_name_lower_key ON kupleros (lower(name)) WHERE NOT deleted;

-- Boats: only the name for now

CREATE TABLE fleet
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  name TEXT NOT NULL UNIQUE,
  created_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Tank registry, with the information required by the authorities. Tanks are soft deleted to keep the fill
-- history intact, so a label only needs to be unique among the owner's active tanks (case ignored, ASCII only
-- here, see kupleros).

CREATE TABLE registry
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  owner_id INTEGER NOT NULL REFERENCES kupleros (id),
  label TEXT NOT NULL,
  meta TEXT,
  location TEXT NOT NULL CHECK (location IN ('kammio', 'kotona', 'varastolla', 'muualla')),
  inspection_due INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Air', 'N32', 'N50', 'O2', 'TMX', 'Ar')),
  volume INTEGER NOT NULL,
  pressure_rated INTEGER NOT NULL,
  pressure_filled INTEGER,
  gasmix TEXT,
  measured_at INTEGER,
  fill_count INTEGER DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT FALSE CHECK (deleted IN (0, 1)),
  created_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

CREATE UNIQUE INDEX registry_owner_label_key ON registry (owner_id, lower(label)) WHERE NOT deleted;

-- Tank fills, about 1000 a year: kept for good

CREATE TABLE fills
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  compressor_id INTEGER NOT NULL REFERENCES compressors (id),
  compressor_hours INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES kupleros (id),
  tank_id INTEGER NOT NULL REFERENCES registry (id),
  pressure INTEGER NOT NULL,
  gas TEXT NOT NULL CHECK (gas IN ('Air', 'N32', 'N50', 'O2', 'TMX', 'Ar')),
  gasmix TEXT,
  notes TEXT,
  started_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  ended_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- The app reads the views at each request: the newest fills (fillslog_view), a user's fills (fills_view) and the
-- latest fill of a tank (registry_view)
CREATE INDEX fills_started_idx ON fills (started_at);
CREATE INDEX fills_user_idx ON fills (user_id, started_at);
CREATE INDEX fills_tank_idx ON fills (tank_id, started_at, id);

-- Ship's log: skippers, routes, fuel, issues and their fixes

CREATE TABLE logbook
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  skipper_id INTEGER NOT NULL REFERENCES kupleros (id),
  ship_id INTEGER NOT NULL REFERENCES fleet (id),
  date INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  engine_hours INTEGER NOT NULL,
  fuel_used INTEGER,
  fuel_filled INTEGER,
  route TEXT NOT NULL,
  issues TEXT,
  fixed_by INTEGER REFERENCES kupleros (id),
  fixed_at INTEGER,
  fix_note TEXT,                          -- what was done, written by whoever marks the issue fixed
  notes TEXT,
  created_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Compressor maintenance records

CREATE TABLE maintenance
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  compressor_id INTEGER NOT NULL REFERENCES compressors (id),
  kuplero_id INTEGER NOT NULL REFERENCES kupleros (id),
  type TEXT NOT NULL CHECK (type IN ('filter', 'oil', 'service', 'repair')),
  hours INTEGER NOT NULL,
  interval INTEGER NOT NULL,
  notes TEXT,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  updated_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Message of the day. deleted_by 0: not deleted (so not a foreign key)

CREATE TABLE motd
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  message TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('admin', 'staff', 'kuplero', 'guest', 'demo', 'nobody')),
  created_by INTEGER NOT NULL,
  deleted_by INTEGER NOT NULL DEFAULT 0,
  valid_from INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  valid_until INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec', '+7 days') * 1000 AS INTEGER)),
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Photos of log entries, mainly to document issues: a small base64 thumbnail here, the photo itself in the file
-- system, served by nginx. Deleted with their log entry (the app removes the files).

CREATE TABLE photos
(
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id <> 0),
  name TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  thumbnail TEXT NOT NULL,
  log_id INTEGER NOT NULL REFERENCES logbook (id) ON DELETE CASCADE,
  created_at INTEGER DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER))
) STRICT;

-- Sessions: a user may have several, from several devices. The app manages expiry, expires_at is a fallback.

CREATE TABLE sessions
(
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES kupleros (id) ON DELETE CASCADE,
  device_info TEXT NOT NULL CHECK (device_info IN ('mobile', 'tablet', 'large')),
  user_agent TEXT NOT NULL CHECK (json_valid(user_agent)),
  revoked INTEGER NOT NULL CHECK (revoked IN (0, 1)),
  seen_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  expires_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec', '+7 days') * 1000 AS INTEGER))
) STRICT;

-- User preferences are kept here, not in the browser, so they follow the user to every device

CREATE TABLE userprefs
(
  user_id INTEGER PRIMARY KEY REFERENCES kupleros (id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  modes TEXT NOT NULL CHECK (json_valid(modes)),
  dark TEXT NOT NULL CHECK (json_valid(dark)),
  light TEXT NOT NULL CHECK (json_valid(light)),
  misc TEXT NOT NULL CHECK (json_valid(misc))
) STRICT;

-- Email links of signup and password reset (secret in the link). The app manages expiry.

CREATE TABLE validations
(
  secret TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES kupleros (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL DEFAULT (CAST(unixepoch('subsec', '+1 hour') * 1000 AS INTEGER))
) STRICT;

-- The health check makes a quick write / read / delete here

CREATE TABLE terve
(
  test TEXT NOT NULL
) STRICT;

-- First generated id of every AUTOINCREMENT table: 1001

INSERT INTO sqlite_sequence (name, seq)
VALUES ('compressors', 1000), ('kupleros', 1000), ('fleet', 1000), ('registry', 1000), ('fills', 1000),
       ('logbook', 1000), ('maintenance', 1000), ('motd', 1000), ('photos', 1000);
