-- Views, SQLite version (replaces sql/steps/50_create_views of the Postgres design, tag postgres-final). The app
-- reads through these and writes to the tables. The Drizzle views in server/src/db/schemas/schema.ts must match:
-- same columns, and .notNull() only on columns that can't be NULL (a column from the optional side of a LEFT JOIN
-- always can).
--
-- "Now" is unixepoch() * 1000, as the timestamps are milliseconds. "The latest X per Y" (DISTINCT ON in
-- Postgres) is ROW_NUMBER() over a window, row 1.

-- Tanks with their owner's name and the latest fill. Soft deleted tanks are hidden here, but they stay in
-- fills_view / fillslog_view, as fills are the official record of compressor use (e.g. to trace tanks filled with
-- an expired filter).

CREATE VIEW registry_view AS
WITH lf AS (
     SELECT tank_id, pressure, gas, notes, started_at,
            ROW_NUMBER() OVER (PARTITION BY tank_id ORDER BY started_at DESC, id DESC) AS n
     FROM fills
)
SELECT r.id,
       k.name AS owner,
       r.owner_id,
       r.label,
       r.meta,
       r.location,
       r.inspection_due,
       r.type,
       r.volume,
       r.pressure_rated,
       r.pressure_filled,
       r.gasmix,
       r.measured_at,
       r.fill_count,
       lf.pressure AS fill_pressure,
       lf.gas AS fill_gas,
       lf.notes AS fill_note,
       lf.started_at AS fill_time,
       r.updated_at
FROM registry AS r
JOIN kupleros AS k ON r.owner_id = k.id
LEFT JOIN lf ON r.id = lf.tank_id AND lf.n = 1
WHERE NOT r.deleted
ORDER BY r.updated_at DESC;

-- All fills, newest first. tank_deleted (also in fillslog_view and filter_expired_view): the placeholder tanks
-- (id < 1001) are stored as deleted to keep them out of the registry, but they are not deleted tanks.

CREATE VIEW fills_view AS
SELECT f.id,
       c.label AS compressor,
       c.id AS compressor_id,
       f.compressor_hours,
       c.model,
       k.name AS user,
       f.user_id,
       r.label AS tank,
       r.id AS tank_id,
       f.gas,
       f.gasmix,
       f.pressure,
       f.notes,
       f.started_at,
       f.ended_at,
       r.deleted AND r.id >= 1001 AS tank_deleted
FROM fills f
JOIN kupleros k ON f.user_id = k.id
JOIN compressors c ON f.compressor_id = c.id
JOIN registry r ON f.tank_id = r.id
ORDER BY f.started_at DESC;

-- Compressors with their latest filter change (most hours, the newest record wins ties); other service types
-- are ignored here.

CREATE VIEW compressors_view AS
WITH lc AS (
     SELECT compressor_id, hours, interval, created_at, notes,
            ROW_NUMBER() OVER (PARTITION BY compressor_id ORDER BY hours DESC, created_at DESC) AS n
     FROM maintenance
     WHERE type = 'filter'
)
SELECT c.id, c.label, c.model, c.hours, c.meta, c.location,
       lc.hours AS changed, lc.interval, lc.created_at AS changed_at, lc.notes
FROM compressors AS c
LEFT JOIN lc ON c.id = lc.compressor_id AND lc.n = 1
ORDER BY c.id;

-- Compressor maintenance, newest first

CREATE VIEW maintenance_view AS
SELECT m.id,
       m.compressor_id,
       k.name AS kuplero,
       m.kuplero_id,
       c.label,
       c.model,
       c.meta,
       c.location,
       m.type,
       m.hours,
       m.interval,
       m.notes,
       m.created_at AS time
FROM compressors AS c
JOIN maintenance AS m ON c.id = m.compressor_id
JOIN kupleros AS k ON k.id = m.kuplero_id
ORDER BY m.created_at DESC;

-- Ship's log, newest first

CREATE VIEW logbook_view AS
SELECT l.id,
       l.ship_id,
       f.name AS ship,
       k.name AS skipper,
       l.skipper_id,
       l.date,
       l.engine_hours,
       l.fuel_filled,
       l.fuel_used,
       l.route,
       l.issues,
       u.name AS fixed_by,
       l.fixed_at,
       l.fix_note,
       l.notes
FROM logbook AS l
JOIN fleet AS f ON l.ship_id = f.id
LEFT JOIN kupleros AS k ON l.skipper_id = k.id
LEFT JOIN kupleros AS u ON l.fixed_by = u.id
ORDER BY l.date DESC;

-- Photos of the log entries

CREATE VIEW photos_view AS
SELECT p.id,
       l.id AS log_id,
       p.name,
       p.width,
       p.height,
       p.thumbnail
FROM photos AS p
JOIN logbook AS l ON p.log_id = l.id
ORDER BY l.id DESC;

-- Tanks kept at the club house ('kammio') whose inspection is due within a month

CREATE VIEW inspections_view AS
SELECT r.id,
       k.name AS owner,
       r.label,
       r.inspection_due AS due
FROM registry r
JOIN kupleros k ON r.owner_id = k.id
WHERE r.location = 'kammio' AND NOT r.deleted AND NOT k.disabled
  AND r.inspection_due < unixepoch('now', '+1 month') * 1000
ORDER BY r.inspection_due ASC;

-- All fills for statistics and invoicing

CREATE VIEW fillslog_view AS
SELECT f.id,
       k.name AS user_name,
       r.label AS tank_name,
       f.pressure,
       f.gas,
       c.id AS comp_id,
       c.label AS comp_name,
       f.compressor_hours AS comp_hours,
       f.started_at AS time,
       r.deleted AND r.id >= 1001 AS tank_deleted
FROM fills f
JOIN kupleros k ON f.user_id = k.id
JOIN registry r ON f.tank_id = r.id
JOIN compressors c ON f.compressor_id = c.id
ORDER BY f.started_at DESC;

-- Fills of the last 12 months done with an expired filter (stats: Expired filter fills). Each fill is compared
-- with the filter change before it on the same compressor (lc: the latest one at or below the fill's compressor
-- hours), so the fills stay in the report after the filter has been changed. A filter lasts 2-8 weeks, older
-- fills are not needed. Fills before the first recorded filter change are not included. The hours are typed by
-- hand and some meters are unreliable: a typo gives a false hit. Deleted tanks are included on purpose.

CREATE VIEW filter_expired_view AS
WITH lc AS (
     SELECT f.id AS fill_id, m.hours, m.interval,
            ROW_NUMBER() OVER (PARTITION BY f.id ORDER BY m.hours DESC, m.created_at DESC) AS n
     FROM fills f
     JOIN maintenance m ON m.compressor_id = f.compressor_id AND m.type = 'filter' AND m.hours <= f.compressor_hours
     WHERE f.started_at > unixepoch('now', '-12 months') * 1000
)
SELECT f.id,
       f.started_at,
       c.id AS compressor_id,
       c.label AS compressor,
       f.compressor_hours,
       lc.hours + lc.interval AS filter_due,
       f.compressor_hours - (lc.hours + lc.interval) AS hours_over,
       r.label AS tank,
       r.deleted AND r.id >= 1001 AS tank_deleted,
       o.name AS owner,
       k.name AS filled_by,
       f.gas,
       f.pressure
FROM fills f
JOIN lc ON lc.fill_id = f.id AND lc.n = 1
JOIN compressors c ON c.id = f.compressor_id
JOIN registry r ON r.id = f.tank_id
JOIN kupleros o ON o.id = r.owner_id
JOIN kupleros k ON k.id = f.user_id
WHERE f.compressor_hours > lc.hours + lc.interval
ORDER BY f.started_at DESC;

-- Users who may log in: activated, not disabled, not deleted

CREATE VIEW users AS
SELECT id,
       name,
       lower(email) AS email,
       activated,
       disabled,
       deleted,
       role,
       pw_hash,
       created_at,
       updated_at,
       expires_at
FROM kupleros
WHERE activated AND NOT disabled AND NOT deleted;

-- Messages of the day that have not expired, newest first. Also the ones whose valid_from is still ahead: the
-- server picks the newest valid one per audience when it sends (srvs/motd.ts), as the cache is reloaded only
-- hourly and after a write.

CREATE VIEW motd_view AS
SELECT id, message, audience, created_by, valid_from, valid_until
FROM motd
WHERE valid_until > unixepoch() * 1000 AND deleted_by = 0
ORDER BY id DESC;
