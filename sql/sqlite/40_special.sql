-- Special rows and club assets, SQLite version (replaces sql/steps/70_add_special and 80_club_assets of the
-- Postgres design, tag postgres-final). In every database, prod included.
--
-- id 0           reserved in the app for "new"
-- id 1           catch-all / default owner
-- id 2 - 9       other special cases (2: the demo user of the dev data, not in prod)
-- id 10 - 99     free
-- id 100 - 999   club assets
-- id 1001 -      normal rows
--
-- Rows below 100 can't be changed by the app, except the password of a user (20_triggers.sql).

-- Urmas is the club's pseudo user and owns all club assets

-- pw_hash '!' is no hash at all: no password matches it, so nobody logs in as Urmas
INSERT INTO kupleros (id, name, email, activated, disabled, deleted, role, pw_hash)
VALUES (1, 'Urmas', 'urmas@kupla.org', TRUE, FALSE, FALSE, 'admin', '!');

-- Placeholder tanks, shown in the fill log: a tank sold or scrapped and no longer in the registry, a guest's tank
-- (a member records the fill), and a club tank in general (the rental tanks have rows of their own below)

INSERT INTO registry (id, owner_id, label, location, inspection_due, type, volume, pressure_rated, deleted)
VALUES (1, 1, '(removed)', 'muualla', unixepoch('2099-12-31') * 1000, 'Air', 1, 1, FALSE),
       (2, 1, '(guest tank)', 'muualla', unixepoch('2099-12-31') * 1000, 'Air', 1, 1, FALSE),
       (3, 1, '(club tank)', 'muualla', unixepoch('2099-12-31') * 1000, 'Air', 1, 1, FALSE);

-- The site's first admin (id 1001). site_db.sh gives it the name, email and password of the site's env (ADMIN_NAME,
-- ADMIN_EMAIL, ADMIN_PW); until then it can't log in ('!' as above). No password or hash is kept in git.

INSERT INTO kupleros (name, email, activated, disabled, deleted, role, pw_hash)
VALUES ('Admin', 'admin@example.org', TRUE, FALSE, FALSE, 'admin', '!');

-- Message for the demo user

INSERT INTO motd (id, message, audience, created_by, valid_until)
VALUES (3, 'Welcome, visitor! This is a demo account with read-only access. Please look around, but trying to change data will not work. If multiple visitors are online and someone changes preferences, it will affect all sessions. You can register for your own account from the login page and have full access.', 'demo', 1, unixepoch('2099-12-31') * 1000);

-- Boats: the club has only 'Urmas'; 'Armas' keeps the app ready for a second one

INSERT INTO fleet (name) VALUES ('Urmas'), ('Armas');

-- Rental tanks kupla-1 .. kupla-12, ids 101 - 112

INSERT INTO registry (id, owner_id, label, meta, location, inspection_due, type, volume, pressure_rated, deleted)
WITH RECURSIVE n (id) AS (SELECT 101 UNION ALL SELECT id + 1 FROM n WHERE id < 112)
SELECT id, 1, 'kupla-' || (id - 100), 'Vuokrapullo 12/232', 'kammio', unixepoch('2030-12-31 12:00') * 1000,
       'N32', 12, 232, FALSE
FROM n;

-- Compressors (hours are set by hand). The booster pump goes with the rest.

INSERT INTO compressors (label, model, hours, meta, location)
VALUES ('kammio', 'Coltri MCH-16', 0, 'Kuplan pääkompura 265l/h, kammiolla kiinteä asennus, automaatti, Air/Nitrox (max 36%), Trimix (21/35), filsun vaihto 10h välein!!', 'kammio'),
       ('matka', 'Coltri MCH-16', 0, 'Kuplan matkakompura 265l/h, bensa/sähkömoottori, manuaalinen, Air/Nitrox (max 36%), Trimix (21/35), filsun vaihto joka sadas täyttö', 'kammio'),
       ('capitano', 'Bauer Capitano', 0, 'Vanha matkakompura, 140l/h, bensa/sähkömoottori, manuaalinen, Air', 'kammio'),
       ('buusteri', 'MPS C2X', 0, 'O2, He, Ar boostaukseen, kaasut vain suoraan varastotankista, pidettävä happipuhtaana ja vaatii erillisen koulutuksen', 'kammio');
