-- Triggers, SQLite version (replaces sql/steps/40_create_triggers of the Postgres design, tag postgres-final).
-- There is no history table in this version, and no NOTIFY.
--
-- SQLite triggers are plain SQL, so a trigger can't work on "the whole row" as the plpgsql ones did: each one
-- names its table's columns. A new column in kupleros must be added to keep_kupleros_placeholders below.

-- updated_at: an AFTER trigger sets it, as SQLite can't change NEW in a BEFORE trigger. Its own UPDATE does not
-- fire the trigger again (recursive_triggers is off by default).

CREATE TRIGGER update_kupleros_updated_at AFTER UPDATE ON kupleros FOR EACH ROW
BEGIN
  UPDATE kupleros SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id;
END;

CREATE TRIGGER update_registry_updated_at AFTER UPDATE ON registry FOR EACH ROW
BEGIN
  UPDATE registry SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id;
END;

CREATE TRIGGER update_compressors_updated_at AFTER UPDATE ON compressors FOR EACH ROW
BEGIN
  UPDATE compressors SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id;
END;

CREATE TRIGGER update_maintenance_updated_at AFTER UPDATE ON maintenance FOR EACH ROW
BEGIN
  UPDATE maintenance SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id;
END;

CREATE TRIGGER update_logbook_updated_at AFTER UPDATE ON logbook FOR EACH ROW
BEGIN
  UPDATE logbook SET updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) WHERE id = NEW.id;
END;

-- Placeholder rows (ids below 100, 40_special.sql) stay as they are. Of the special users (Urmas, the demo user)
-- only the password may change; the registry placeholders ('(removed)', '(guest tank)', ...) not at all. Club
-- assets (100 - 999) and normal rows are not affected. Inserts are not checked. The BEFORE triggers run before
-- the updated_at ones, so a refused change never gets that far.

CREATE TRIGGER keep_kupleros_placeholders BEFORE UPDATE ON kupleros FOR EACH ROW
WHEN OLD.id < 100 AND (
     NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.email IS NOT OLD.email
     OR NEW.activated IS NOT OLD.activated OR NEW.disabled IS NOT OLD.disabled OR NEW.deleted IS NOT OLD.deleted
     OR NEW.role IS NOT OLD.role OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at)
BEGIN
  SELECT RAISE(ABORT, 'placeholder row of kupleros can not be changed');
END;

CREATE TRIGGER keep_kupleros_placeholders_delete BEFORE DELETE ON kupleros FOR EACH ROW
WHEN OLD.id < 100
BEGIN
  SELECT RAISE(ABORT, 'placeholder row of kupleros can not be deleted');
END;

CREATE TRIGGER keep_registry_placeholders BEFORE UPDATE ON registry FOR EACH ROW
WHEN OLD.id < 100
BEGIN
  SELECT RAISE(ABORT, 'placeholder row of registry can not be changed');
END;

CREATE TRIGGER keep_registry_placeholders_delete BEFORE DELETE ON registry FOR EACH ROW
WHEN OLD.id < 100
BEGIN
  SELECT RAISE(ABORT, 'placeholder row of registry can not be deleted');
END;
