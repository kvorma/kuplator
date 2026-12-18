# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Kuplator is a dive club web app (tank registry, compressor fills and maintenance, boat logbook, stats). It runs on **Bun +
SQLite** (`bun:sqlite`), renders HTML on the server with **@kitajs/html** JSX, and uses **htmx** (v4) with **BeerCSS** on the
client. There is no client-side framework or build step for the front end.

## Dev environment

- Development and Claude sessions reside in a laptop ('local') running bun natively, with its SQLite file in
  `/opt/kuplator/local/db`
- Cloud VM hosts 3 virtual hosts ('kuplator', 'demo', 'dev') fronted by Nginx. Each vhost has its own server container,
  with its SQLite file on the host (`/opt/kuplator/<site>/db`). Nginx runs on OS level. Communication over UNIX sockets.

## Layout

- `server/`: the Bun app (all commands below run from here)
- `sql/`: the database schema (`sql/sqlite/*.sql`: tables, triggers, views, special rows), seed data and setup
  scripts. **This is the source of truth for the DB.**
- `sites/`: the config of each site, `.env.<site>` + `.env.common` with the secrets encrypted by dotenvx, and
  `.env.keys`: all git-ignored links to the private ops repo `~/dev/my/vm/sites`. Package scripts, `sql/Makefile`
  and `sites/dc` (docker compose with the env of a VM site's `conf/`) load them; nothing reads a `.env` file
  directly. README, "Configuration".
- The private ops repo `~/dev/my/vm` (laptop only, never pushed; its README and CLAUDE.md) holds the env files, the
  VM's nginx configuration (`nginx/`), the backup scripts and timers (`backup/`) and `SHARED.md`, the names the
  projects on the VM rely on from each other. **A change to nginx, or to anything listed in `SHARED.md` (the
  Content-Security-Policy in `server/e2e/csp.txt`, the `/opt/kuplator` paths, the sockets), updates
  `~/dev/my/vm/SHARED.md` in the same change.** Never copy its files into this public repo.
- `server/utils/deploy <site> <ref> [full|sql]` (on the laptop): `git archive` of a commit (plus the git-ignored
  files under `public/` from the working tree: `bun run sprites` first) and the site's env files
  by rsync to `/opt/kuplator/deploy/<site>/{src,conf}` on the VM, then `ssh -t` runs `server/utils/build` there:
  builds the Docker image, rsyncs `server/public` to `/opt/kuplator/<site>/www`; `full` also restarts the server,
  `sql` first recreates the DB. Compose runs through `./dc` in the deploy folder. README, "VM sites"
- Images, icons and fonts are not in git (not to be published): `server/public/images`, `public/icons` and
  `public/css/*.woff2` hold only the files the pages use (the laptop has the master copies; `utils/deploy` sends
  every git-ignored file under `public/`). Unused ones and originals go in the root's `images/` (git-ignored, not
  deployed), the seed photos of the test data in `images/seed-photos` (deploy sends them, `make <site>` copies them
  in). README, "Images, icons and fonts"
- `sites/docker-compose.yml`: the `server` service (and `mailpit` for dev)

## Commands

```bash
cd server
bun run dev                       # watch mode, runs src/index.ts (env from ../sites/.env.local + .env.common)
bun run build                     # production bundle into build/
node_modules/.bin/tsc --noEmit    # type check (no tsc script defined)
node_modules/.bin/tsc --noEmit -p e2e  # type check the e2e tests (Playwright does not)
oxlint                            # lint (.oxlintrc.json, correctness rules only)
oxfmt <files>                     # format (.oxfmtrc.json: 2 spaces, no semicolons, single quotes, width 120)
                                  # always name the files: bare `oxfmt` rewrites the vendored js/css in public/ too
bun run loglevel                  # dev server: debug logging on / off (SIGUSR1). Never `pkill bun`: it also hits the
bun run stop                      # `bun run dev` parent process (see README, "Data and caching")
bun run check:dom                 # DOM id rules of src/dom.ts (ids in hx-on strings, local.js and css)
bun run check:views               # Drizzle views vs a fresh seeded DB: columns, and no NULL in a .notNull() one
bun run sprites                   # public/svg/*.svg -> public/icons/sprites.svg (git-ignored; utils/deploy sends it to the VM)
bun run db:pull                   # drizzle-kit pull into drizzle/ (git-ignored), to compare with the hand-written schema.ts
bun run e2e                       # Playwright e2e tests in e2e/: a fresh e2e/e2e.db, Mailpit, own app servers (README)
bun run e2e:dev                   # the same against dev.vode.iki.fi; the DB and mail tests skip
bun run e2e:dev:full              # all of them: dev's DB over ssh, a tunnel to its Mailpit (README, on demand)
```

There are no unit tests. The e2e suite runs each test on desktop Chromium and iPhone / iPad WebKit, on a database
made anew for each run; logins use the seed users with `E2E_PW` (the demo user `DEMO_PW`) from `sites/.env.common`.

Database setup (from `sql/`, env supplied with dotenvx; needs `sqlite3` and bun):

```bash
make local          # REPLACES the laptop's DB (SITE_DB) with schema, seed and fake data (sqlite/site_db.sh)
make dev|demo       # the same for a VM site (run there, or utils/deploy <site> <ref> sql, which stops the server first)
make prod           # schema, special rows and the first admin (ADMIN_* of the env), only when there is no DB yet
```

`sqlite/create_db.sh` runs the `sqlite/NN_*.sql` files in name order (edited by hand: `10_tables.sql`,
`20_triggers.sql`, `30_views.sql`, `40_special.sql`), then `sqlite/seed.ts` loads `seed_data/*.csv` and generates the
fake data (not for prod). `sqlite/set_admin.ts` gives the first admin (id 1001) `ADMIN_NAME`, `ADMIN_EMAIL` and
`ADMIN_PW`; seed.ts hashes `E2E_PW` for the test users and `DEMO_PW` for the demo user. No password or hash is kept in git.
A running server keeps the replaced file open: restart it.

## Architecture

### Request flow (`src/index.ts`)

- `/htmx/auth/:ep` (GET/POST): `auth.getUserSession(req)` resolves the `Kuplator-ses` session cookie
  (`__Host-Kuplator-ses` without devMode) to an in-memory `Session` (which points to its `User`). GET goes to
  `htmx/ctrl/hxGet.ts` and POST to `hxPost.ts`. Both first check the `X-Run-Id` header (`runID` in `main.ts`, rendered into `<body data-run>`,
  sent by `local.js`): a page rendered by an earlier server process is reloaded (GET: `HX-Refresh`, POST: the form is
  not applied and the error snackbar reloads the page). Logout is exempt.
- `/htmx/pub/:ep`: login, signup and password reset (`htmx/ctrl/hxPublic.ts`, `htmx/public/`).
- `/htmx/deep/:uuid?op=reset|confirm`: email links, checked against the `validations` table.
- `/*`: a known page name renders a full HTML page (`src/html/`), otherwise 404.

Each page has the same parameters: `?op=<operation>&act=<sub-action>&id=<n>`.

- **Op tables.** Each page lists its operations once, as `op name -> function`, in an object with `get` and `post`
  (`tanksOps` in `pages/tanks/ops.tsx`, ...). A POST op can instead be a table of sub-actions
  (`?op=account&act=passwd`, used by the settings and admin dialogs). `htmx/ctrl/pages.ts` collects all tables and
  `htmx/ctrl/ops.ts` looks the op up and rejects unknown ones. **To add an operation, write the function and add
  one line to the page's table.**
- **Every op returns an `HxResult`**, built with the helpers in `htmx/lib/result.ts`: `hxOk(html, ...headers)`,
  `hxMsg('text', ...headers)` (snackbar message), `hxErr('code', detail?)` (error snackbar; the HTTP status comes
  from the error code), `hxFieldErr(field, 'code')` (error shown on the form field of that name, for an error the
  user can fix in one field), `hxRemoved(msg)` (the list row that sent the request deletes itself), `hxFatal('code')` (error that logs the user out) or
  `hxStore(page, msg, write)` (run the db writes and cache reload, then refresh the page; a throw becomes
  `hxErr('db')`). Extra headers come from `hdr.*` (`hdr.location`, `hdr.data`, `hdr.retarget`, ...). The
  dispatchers turn the result into a `Response` with `toResponse()` (`htmx/lib/response.tsx`); `hxGet` also adds
  the app bar when `op=tab`.
  The public handlers in `htmx/public/` (login, signup, reset) return an `HxResult` too.
- Only full pages return a `Response` directly (`pageResponse`, `errorPageResponse`): first page load and the
  email links. Naming: `hx*()` is a handler result, `hdr.*` a header, `*Response()` a `Response`.
- Build URLs with the typed `apiGet()` / `apiPost()` helpers (`htmx/ctrl/urls.ts`). Their allowed `op` / `act` names
  come from the op tables, so a URL for an op without a handler doesn't compile.
- Only `hxGet.ts` and `hxPost.ts` may import `ctrl/pages.ts` at runtime; everything else uses `import type`. A
  component importing it would create an import cycle that can crash at startup.
- Page code lives in `src/htmx/pages/<page>/`, named as the page's URL and op table (`comps`, `compsOps`):
  `ops.tsx` (the op table and its POST functions, on every page), `index.tsx` (the page render; in
  `settings/admin` and `settings/staff`, their sidebar menu), `modals.tsx` (forms and popups) and `cards.tsx`
  (the cards and lists). The browser reports (`browserOps`) are in `htmx/ctrl/browser.ts`.
- What a modal GET returns has one outermost element with the id `modal-form`: `<ModalForm>` (a form) or
  `<ModalBody>` (anything else), both in `dialogs/modal.tsx`.
- JSX components return **strings** (kitajs). Results are cast with `as string`.

### State and caching (all in memory, single process)

Expected scale: about 100 users, about 500 tanks, about 1000 fills a year, and few concurrent users. Most data is
deliberately kept in memory for simplicity. Linear scans (`.find()` / `.filter()` over cached arrays) and full cache
reloads after writes are fine at this size. Don't treat them as performance problems or add indexes, maps or
pagination unless asked. Prefer simple code to optimizations.

- `src/main.ts` exports the globals `db` (Drizzle), `auth` (`srvs/auth.ts`), `views` (`srvs/views.ts`) and `motds`
  (`srvs/motd.ts`, message of the day), created in `startUp()`. `hourly()` runs from `Bun.cron` and expires sessions and
  refreshes caches.
- `Auth` keeps `Map<token, Session>`, persists it to the `sessions` table and restores it on startup. It keeps one
  `User` per user id, shared by all sessions of that user, and drops it with the user's last session. It also caches
  all non-deleted users (`auth.users`, `auth.allUsers`) for admin search and name/email uniqueness checks
  (`isValidName` / `isValidEmail`).
- Each cached view is a `Cached<Row>` (`srvs/cache.ts`): `.list`, `.byId(id)`, `.load(limit)`.
  `Views` (`views`) holds the **shared** ones as fields (`views.compressors`, `maintenance`, `logbook`, `photos`,
  `fillslog`, `fleet`, `registry`) plus a few derived helpers (`compressorNames`, `tanksOf`, `compressorHours`).
  `User` (`srvs/user.ts`) caches only the user's **fills**, shared by the user's sessions, so a write in one
  session shows in the others. The user's tanks come from `views.registry` (`ses.user.tankList`, `getTankById`).
- Data is read from SQL **views**, but writes go to the base tables. After a write, call
  `views.reload('<key>', ...)` or `ses.user.reloadCaches()` (fills and registry). Reloads of one view queue on a
  mutex; a queued reload is skipped only if another one started after it was requested, so a reload after a write
  always sees that write.
- `.list` and `.byId()` return the cached arrays and rows themselves, typed `readonly`: never change them in place
  (`.toSorted()`, `.filter()` or a spread copy instead).
- Every cache load is validated with Zod schemas generated from the Drizzle view definitions (`db/validation.ts`). **If
  the parse fails, the error is only logged and the old cached data is kept**, so a SQL view that returns NULL in a
  column Drizzle declares `.notNull()` makes that list stop updating without any visible error.
- Handlers get the `Session` as `ses` (`GetProps` / `PostProps`). `Session` (`srvs/session.ts`) holds the
  per-session state: token, expiry, device class and color scheme (`ses.dev`), and the UI state `ses.eph` (selected
  tank, compressor, ship, pending photos), cleared on full page reload. All tabs of one login share the session:
  `ses.eph` holds only defaults and drafts, never which record a request edits. The record id comes with the
  request (`apiPost(…, id)`), the header select's value with `hx-include` (`e2e/tabs.spec.ts`). Account info,
  preferences, caches and `pers.filling` (an ongoing fill, shown in all sessions) are per user: `ses.user.*`. `ses.bg` is the user's
  background for the session's color scheme.

### Database

- SQLite since 2026-12-17 (the report and the plan: `SQLITE.md` in the private notes). No roles or grants: the app is the only user of the file.
- Drizzle schema: `src/db/schemas/schema.ts` (`sqlite-core`, written by hand to match `sql/sqlite/`) and
  `relations.ts`. It is **excluded from oxfmt**. The views are declared `.existing()`: their SQL is only in
  `sql/sqlite/30_views.sql`. Timestamps are integer milliseconds read as `Date`, booleans 0/1, enums text with a
  CHECK (`roles.enumValues`, ...), JSON text.
- Driver: `bun:sqlite` (`drizzle-orm/bun-sqlite`), one `Database` opened on `DB_FILE` in `db/connect.ts`, which
  sets `foreign_keys` and `busy_timeout` per connection; raw SQL uses it as `db.$client`. `getError`
  (`lib/error.ts`) maps the SQLite error code (`SQLiteError.code`, e.g. `SQLITE_CONSTRAINT_UNIQUE`) to an HTTP status.
- When changing a view, keep column nullability in sync with the Drizzle `.notNull()` flags (see the cache note above),
  and run `bun run check:views`.
- `db.query.*` uses the Drizzle v1 relational API (`where: { field: value }`). Other code uses the query builder with
  `eq`/`lt`.
- Login and user lookups go through the `users` view (activated, not disabled, not deleted, email lowercased). User
  deletion is soft: `whiteOutUser` anonymizes the row.
- Form text goes through `toString(value, kind)` (`db/validation.ts`): it trims, a `name` also gets single spaces,
  and an empty nullable field gives `null`. Passwords are taken as typed. Emails are stored lowercased.
- Names (user names, tank labels) keep their case in the DB. Compare and sort them only with `sameName` / `byName`
  (`lib/names.ts`: Finnish collation, case and accents ignored). The unique indexes on `lower(name)` /
  `lower(label)` are a looser safety net (SQLite's `lower()` folds ASCII only).
- **ID conventions:** generated IDs start at **1001** (`DBFIRST`). The special ids are constants in `db/ids.ts`. The id
  columns are declared generated in `schema.ts`, so Drizzle leaves an `id` of the values out of inserts (the app's
  values often carry 0); `CHECK (id <> 0)` refuses a 0 that gets through.
  - **1** is reserved for placeholder rows (e.g. `kupleros.id = 1`, `registry.id = 1 '(removed)'`); 2-9 are other
    placeholders (`GUEST`), 100-999 club assets (rental tanks).
  - **0** never appears in the DB. In code it means "new / nothing selected": a form with `id = 0` or no id inserts,
    a non-zero id updates, and `ses.eph.selected* = 0` means no selection or "All".
  - Exceptions: `sessions` (keyed by `token`), `validations` (keyed by `secret`) and `userprefs` (keyed by `user_id`)
    have no generated IDs of their own.
- **Where types and constants live.** A value set keeps its list, type, guard (`isX`) and converter (`toX`) in one
  file. `src/types.ts`: app value sets with no DB enum (themes, views, tank pools, `UserAgent`); it imports nothing
  from the app. `db/types.ts`: row types, DB enum types and the JSON shapes of `userprefs`. `db/validation.ts`: all
  Zod schemas (cache reads and insert/update writes), DB enum guards, `toString` / `toInt`; it must not import
  `@/main` (`config.ts` uses it). `db/ids.ts`: special ids. `config.ts`: runtime config and secrets only.
  `srvs/types.ts`: session and user state with their `empty*` defaults. `htmx/types.ts`: handler and result types.
  `htmx/config.tsx`: UI constants. Low level code logs with `lib/logger.ts` (`@/main` re-exports `logger`).
- The statistics are listed once in `stats` (`htmx/pages/stats/index.tsx`): menu name, page function, and
  `staff: true` for a staff-only one (left out of the menu, refused by `ops.tsx`). Item id = 1001 + index, so add
  new ones at the end. Fills per member come from `fillsPerMember()` in `stats/fillStats.tsx`
  (the year in Finnish time, computed in the app). The reports show names only, no email addresses.
- App config and secrets come from env only, read at startup by `src/config.ts` (`WEB`, `LOGLEVEL`, `DEMO_USER`,
  `DB_FILE`, `KUPLERO_SECRET`, `SMTP_*`, ...). None of it is in the DB.

### Client

- `server/public/js/local.js` plus htmx and hx-live. No inline `onclick=` / `onchange=`: the sites' CSP blocks
  them (the e2e servers send the same CSP, `bun run dev` none); use `hx-on`. `<body>` `data-nav` tells where the app's navigation bar is (`side` or `bottom`). The README in `server/README.md` has more DOM notes.
- CSS layers: `@layer beer-fix, beer, app` (`html/page.tsx`). Our rules go in `app` (`app.css` etc.), never
  `!important`: BeerCSS's `!important` helpers win over any `!important` in a later layer. An override of a BeerCSS
  `!important` goes in `important.css` (layer `beer-fix`, first), and only there.
- `<body data-dev>` is the device class. Content that differs by device is chosen on the server (`ses.isMobile`);
  looks that differ go in css on `body[data-dev='mobile']`, not in `isMobile` props or media queries.
- DOM ids referenced across files are listed in `src/dom.ts`: `id={ID.main}` on the element, `sel(ID.main)`
  (`'#main'`) in references. An element gets an id only when something needs to find it. Ids used inside one file
  only stay local. Form fields get `f-<name>` from `fieldId()` for `label for`; refer to a field by name, not id.
  css uses the registry names as text (`bun run check:dom` compares them); `local.js` gets selectors as arguments.
- hx-live re-runs every expression on the page after any DOM change or input. Lists are therefore filtered by one
  generated css rule (`LiveFilter` / `filterCss` in `htmx/lib/cards.tsx`, with a copy of `filterCss` in `local.js`);
  cards and rows only carry `data-tag1` / `data-tag2`. Don't add an `hx-live` per card or row.
- Glass (`.glass` -> `.frosted`, a `backdrop-filter`) only on elements of bounded size: Safari drops the blur on an
  element taller than about 16384 px. A table that can grow long goes in `<TableBox>` (`html/page.tsx`), which
  carries the glass and scrolls the table (README, "glass").
- Photos are resized in the browser, converted to webp on the server (`Bun.Image`), and stored under
  `${Config.baseDir}/www/photos/<2 chars>/<uuid>.webp`.

Path aliases: `@/*` maps to `server/src/*`, and `@pages/*` maps to `server/src/htmx/pages/*`.

`server/AJAX-FLOW.md` describes the request flow in detail, and `server/DOM-FLOW.md` the browser side: page load,
dialogs, server events and every `hx-on` / `hx-live` listener. Keep its tables current when you add or remove one.

### Production

- [KV] The app is not in production yet. A cloud VM
  from Hetzner (Debian, x64, 2 vCPU, 8 GB, 80 GB SSD) runs the app in a Docker container per site (its SQLite file on the host), with
  nginx on the host as reverse proxy, TLS termination and rate limiter (the ops repo's `nginx/`).
- The VM serves four sites, three of them Kuplator (deploying: server/README.md, "VM sites"):
  - kuplator.vode.iki.fi: eventual production (target: year end)
  - demo.vode.iki.fi: demo site, online since 2026-11-23
  - dev.vode.iki.fi: dev, for testing
  - vode.iki.fi: a static photo site, not part of Kuplator: the photosite project (`~/dev/photosite`, its frame
    `nginx/iki` and its rules). It relies on names in the ops repo's nginx (`map_hash_*`, the zone `connperip`):
    `~/dev/my/vm/SHARED.md` lists them.

### Documentation

- Claude keeps the docs current in the same change as the code, and removes entries that have become obsolete.
- The repo is public on GitHub (kvorma/kuplator) since 2026-12-18, when it started again from one commit: a push of
  `main` publishes at once. The earlier history, with the Postgres design (tag `postgres-final`), is in
  `~/dev/my/kuplator-history.git`, only on the laptop. **Never push it or fetch from it here**: it has private data.
- Only the code docs are public (this file, the root's `README.md`, which is the short front page, `server/README.md`,
  `AJAX-FLOW.md`, `DOM-FLOW.md`). Plans, reviews,
  notes and TODOs are private, in `~/dev/my/vm/notes/kuplator/`: the planning docs (`SQLITE.md`, `STATE-PLAN.md`,
  `DIALOGS-AND-STATE.md`) and `archive/` (naming conventions and how they came about, `NAMING.md`; earlier
  reviews, proposals, notes and TODOs; `sql-old/`; history only: don't update it). Never add such docs here.
