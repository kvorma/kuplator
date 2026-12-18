# Kuplator

A small web app for our diving club. It keeps track of:

- **Registry**: members' scuba tanks (gas, pressure, inspection due dates)
- **Fills**: who filled which tank with which compressor, and when
- **Compressors**: running hours, filter changes, oil changes and other maintenance
- **Ship's log**: boat trips, engine hours, fuel, issues and photos
- **Statistics**: fills per member per year, upcoming tank inspections, compressor logs, and (for staff) the
  fills of the last 12 months done with an expired filter. Names only: the reports show no email addresses

It is a hobby and learning project. The goal is to try out server-rendered HTML with htmx instead of a client-side
framework.

## Tech stack

- [Bun](https://bun.sh): runtime, HTTP server (`Bun.serve` routes), bundler, cron, image resizing
- [SQLite](https://sqlite.org) through `bun:sqlite`: one database file per site, with tables, views and triggers
  (see `../sql`)
- [Drizzle ORM](https://orm.drizzle.team) (v1 RC) with [Zod](https://zod.dev) for validating query results
- [@kitajs/html](https://github.com/kitajs/html): JSX that renders straight to HTML strings on the server
- [htmx](https://htmx.org) v4 + hx-live: AJAX and small bits of reactivity in the browser
- [BeerCSS](https://www.beercss.com): Material Design CSS

## Getting started

You need Bun, [dotenvx](https://dotenvx.com) and the `sqlite3` command line tool.

1. The config: copy `../sites/.env.example` to `../sites/.env.local` and `../sites/.env.common`, and fill in
   each file's part (see "Configuration" below). They are git-ignored; encrypt the secrets with dotenvx.
2. Create the database (this **replaces** any existing one at `DB_FILE` of `.env.local`):
   ```bash
   cd ../sql
   make local      # sqlite/site_db.sh with the env of ../sites/.env.local + .env.common (dotenvx)
   ```
   This creates the tables, views and triggers, loads seed data and generated test data, and gives the first admin
   `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PW`. The test users (`admin@tes.ti`, `kuplero@tes.ti`) have the
   password `E2E_PW` and the demo user (`demo@kupla.org`) `DEMO_PW`. A running server keeps the old file open: restart it.
3. Run the server:
   ```bash
   cd ../server
   bun install
   bun run dev     # watch mode
   ```
4. The pages have no images, icons or fonts until you add them: see "Images, icons and fonts".

Other useful commands:

```bash
bun run build                     # production bundle into build/
node_modules/.bin/tsc --noEmit    # type check
node_modules/.bin/tsc --noEmit -p e2e  # type check the e2e tests (Playwright does not)
oxlint                            # lint
oxfmt <files>                     # format; name the files, bare `oxfmt` also rewrites the vendored js/css in public/
bun run loglevel                  # dev server: switch the log level (SIGUSR1)
bun run stop                      # dev server: shut down (SIGTERM)
bun run check:dom                 # check the DOM id rules of src/dom.ts
bun run check:views               # check the Drizzle views against a fresh seeded database
bun run db:pull                   # the database as Drizzle sees it, into drizzle/ (git-ignored): compare with schema.ts
bun run e2e                       # run e2e test suite (on a database of its own)
```

The app is not deployed yet. A production-like setup runs in containers on a separate cloud VM: `../sites` has the
config of each site (dev/test, demo, prod) and the tools to build the docker images. `utils/deploy` sends a commit
from the laptop to a site ("VM sites"). Docker compose manages the containers: the common `docker-compose.yml` runs
the server (and Mailpit on dev), always through `../sites/dc`, which supplies the site's env. Each site's SQLite file is on the host, in `/opt/kuplator/<site>/db`.

### Configuration

All config comes from the environment, which [dotenvx](https://dotenvx.com) (3.x) fills from two files in
`../sites`: the site's file and the shared one, in that order (the first value wins, so the site overrides common).
They are not in git here: on the author's laptop they are links to the private ops repository (`~/dev/my/vm/sites`,
its secrets encrypted), which also holds the VM's nginx configuration and the backup scripts.

```
sites/.env.common              shared: DB_FILE, SITE_DB, SMTP host and account, MAIL_FROM, signup secret, the first
                               admin (ADMIN_NAME, ADMIN_EMAIL, ADMIN_PW), E2E_PW, DEMO_PW, restic
sites/.env.local               the laptop: bun run dev, e2e, db:pull, make local; DB_FILE, E2E_DB_SSH
sites/.env.dev|demo|prod       the VM sites: PROJ, TITLE, WEB, overrides (dev: Mailpit)
sites/.env.keys                the private keys, one per file: never in git
sites/.env.example             every variable with a placeholder: the start for your own files
```

- Secret values are encrypted in place, the rest is plain text, so a diff shows what changed. Change a secret with
  `dotenvx set KEY value -f ../sites/.env.<file>` (encrypts), a plain value by editing the file (or `set --plain`).
  Never run a bare `dotenvx encrypt` on them: it encrypts every value.
- `${...}` expands only against what is already loaded: the site file and the earlier lines of common. So common
  can use the site's `PROJ` (`SITE_DB=/opt/kuplator/${PROJ}/db/kuplator.db`), but a site file must not refer to
  common.
- Who reads it: the package scripts (`dev`, `db:pull`, `e2e*`) run under `dotenvx run -f ../sites/.env.local -f
  ../sites/.env.common`; `make <site>` in `../sql` the same with that site's file; on the VM `sites/dc` (=
  `docker compose` with the env, run in `sites/<site>`). The server container gets only what the app reads
  (`environment:` in `docker-compose.yml`). A plain `bun src/index.ts` or `docker compose` has no config.
- The database is a file with no passwords: `DB_FILE` is the path the server opens (in a container
  `/kuplator/db/kuplator.db`; the laptop sets its own), `SITE_DB` the same file seen from the host, for the scripts
  in `../sql`. Anyone who can read the file reads everything, so on the VM the `db` folder belongs to `www-data`
  (the container's user) and the group `vode` only (`server/utils/build`).
- `NODE_ENV` is `production` (common) except on local and dev. The app reads it as `Bun.env.NODE_ENV`:
  `bun build` replaces `process.env.NODE_ENV` with a constant. `development` sets Bun's
  `development` server option and `Config.devMode` (session cookie without `__Host-`, debug lines in the menus).
  The "Mode:" line of the startup log shows it.
- `DEMO_USER=<email>` puts a Demo button on the login page, which logs in as that account without a password. The
  account must exist with the role `demo` (the seed data has `demo@kupla.org`, prod has none); any other is refused.
  Empty: no button. Demo accounts, this one too, can always log in with their password.

Nginx (in the ops repository) runs on OS level in front of them and does TLS, rate limiting and serves static files.

### Images, icons and fonts

The repository has no images, icons or fonts: the photos and pictures are the author's own and are not published,
and the fonts are downloaded. A clone runs, but the pages miss their backgrounds, logos and symbols until you supply
your own files under the names the pages use (`grep -rhoE "/public/(icons|images)/[^\")]+" src public/css`).

- `public/images`, `public/icons` and `public/css/*.woff2` are git-ignored and hold only the files the pages use.
  The author's laptop has the master copies; `utils/deploy` sends them to a site. Unused images and originals are in
  the root's `images/` (git-ignored, never sent).
- The seed photos of the test data (the photos of the CSV log entries) are in the root's `images/seed-photos`
  (`<2 chars>/<uuid>.webp`, as the app stores them) with `thumbs.sql`, their rows, which
  `../sql/sqlite/seed_thumbs.sh` makes on the laptop (ImageMagick) when a photo changes. `make local|dev|demo`
  copies them into the site's photos and loads `thumbs.sql`; `utils/deploy` sends the folder. Without it the test
  data has no photos.
- `public/icons/sprites.svg` is made from `public/svg/*.svg` (in git) with `bun run sprites`.
- The icon fonts: `utils/iconfont.sh` downloads the Material Symbols subset the app uses from Google Fonts (saved
  as `fonts.woff2`: rename it to `public/css/material-symbols-app-300.woff2`; `material-symbols-subset.woff2`,
  the name BeerCSS loads, links to it).

### VM sites

The laptop deploys: the VM has no checkout and needs no access to the git server. `utils/deploy` sends one commit
to a site and builds it there:

```bash
utils/deploy dev sqlite       # the app at a ref (branch, tag, commit) to dev, new Docker image, public/ to www/
utils/deploy demo main full   # the same, and restart the server (logs follow; Ctrl-C leaves it running)
utils/deploy dev sqlite sql   # the same, and first recreate the DB (make <site>): DESTROYS ITS DATA
```

It sends the commit, never the working tree (`git archive` of `server`, `sql`, `sites/dc`, `sites/docker-compose.yml`)
to `/opt/kuplator/deploy/<site>/src`, with a `DEPLOYED` file (commit, ref, time; its first line is the image's
`BUILD`, shown in the startup log). The images, icons and fonts come from the working tree (every
git-ignored file under `public/`, see "Images, icons and fonts"); make `sprites.svg` first with `bun run sprites`. The site's `../sites/.env.<site>` and `.env.common` go to `.../conf`. Then
`ssh -t` runs `build` there; sudo asks for the password.

The deploy folder is outside `/opt/kuplator/<site>`, which the server container mounts: the app never sees its
source or keys. On the VM, in `/opt/kuplator/deploy/<site>`:

```bash
cat src/DEPLOYED       # what runs
./build [full|sql]     # build again what is there (link to src/server/utils/build)
./dc logs -f server    # any docker compose command, with the site's env (link to src/sites/dc)
```

A new site needs, once: `.env.<site>` (see "Configuration"), `/opt/kuplator/<site>` (owner `vode`), and
`/opt/kuplator/deploy/<site>/conf/.env.keys` with the site's and common's private keys (`chmod 600`; deploy never
sends it). `/opt/kuplator/deploy` belongs to `vode`.

The VM needs `sqlite3` (`apt install sqlite3`) and bun for the user `vode` (`make <site>` runs `seed.ts`). The
database is `/opt/kuplator/<site>/db/kuplator.db`: the folder is `www-data:vode`, mode 2775 (`./build` sets it), the
file `www-data`, mode 664 (`make <site>` sets it), so the scripts in `../sql` can use it while the server runs.
SQLite gives the `-wal` and `-shm` files the mode of the database. A tool run as `vode` while the server is down
leaves them to `vode` only until they are deleted, which SQLite does when the last connection closes.

### Backups

A nightly `VACUUM INTO` copy of the prod and demo databases, pushed with their photos by restic to a Hetzner Storage
Box. The scripts, the systemd timers, getting a copy back and restoring a site are in the private ops repository
(`~/dev/my/vm`, its README, "Backups"). A copy is itself a database file: a restore puts it in place of the site's
`kuplator.db` with the server stopped.

## How it works

### Requests

All pages are rendered on the server. The browser only ever receives HTML.

| Path                          | What                                                          |
| ----------------------------- | ------------------------------------------------------------- |
| `/`, `/tanks`, `/comps`, ...  | full page (redirects to `/login` when there's no session)     |
| `/login`, `/signup`, `/reset` | public pages                                                  |
| `/htmx/auth/:page?op=..`      | htmx requests from logged-in users (GET and POST)             |
| `/htmx/pub/:page?op=..`       | htmx requests from public pages (login, signup, reset)        |
| `/htmx/deep/:uuid?op=..`      | links sent by email (activate account, reset password)        |
| `/public/*`, `/photos/*`      | static files and logbook photos (nginx serves them on the VM) |
| `/terve`                      | health check                                                  |

An authenticated request goes through these steps (`AJAX-FLOW.md` has the full picture):

```
index.ts  ->  auth.getUserSession(cookie)  ->  Session (ses, ses.user)
          ->  htmx/ctrl/hxGet.ts  / hxPost.ts               checks (path, admin, staff, run id), central try/catch
          ->  htmx/ctrl/ops.ts: runGet / runPost            looks ?op= (and ?act=) up in the page's op table
          ->  htmx/pages/<page>/ops.tsx                     the function for that op
          ->  toResponse(result)                            HxResult -> Response
```

- Every request has the same parameters: `?op=<operation>&act=<sub-action>&id=<n>`.
- **Op tables.** Each page lists its operations once, as `op name -> function`, in an object with `get` and `post`
  (`tanksOps` in `pages/tanks/ops.tsx`, ...). `htmx/ctrl/pages.ts` collects the tables. An unknown op is
  rejected. To add an operation, write the function and add one line to the page's table.
- **Every op returns an `HxResult`**, built with the helpers in `htmx/lib/result.ts`: `hxOk(html, ...headers)`,
  `hxMsg('text')` (snackbar message), `hxErr('code')` (error snackbar; the HTTP status comes from the code),
  `hxFieldErr(field, 'code')` (error shown on one form field) or `hxStore(page, msg, write)` (db write, then
  refresh the page). `hxGet` adds the app bar when switching tabs (`op=tab`).
- URLs are built with the typed helpers `apiGet()` and `apiPost()` (`htmx/ctrl/urls.ts`). Their allowed `op` and
  `act` names come from the op tables, so a URL for an op without a handler doesn't compile. The public pages use
  `pubPost()` / `pubUrl()` (`htmx/ctrl/hxPublic.ts`); logout, the only POST without an op table, has `logoutUrl`.
- **Server restarts.** Each server process has its own run id (`runID` in `main.ts`). Pages carry it in
  `<body data-run>` and send it back in the `X-Run-Id` header (`local.js`). A request from a page rendered by an
  earlier process is answered with a page reload (GET) or a "Server restarted" snackbar that reloads the page
  (POST, the form is not applied), because the session's UI state is gone. `AJAX-FLOW.md` has the details.
- Text from users or the database is escaped with `e()` / `f()` (`lib/utils.ts`) when it is a JSX child. Attributes
  get the plain value: kitajs escapes those itself.

### Data and caching

The server is a single process that keeps a lot in memory:
_Note Bun reports RSS: 50 / 60 MB (Mac/Linux) after startup and less after hourly job.
This with test data and few sessions loaded in so keeping data in memory is practical_

- `Auth` (`srvs/auth.ts`): logged-in sessions (cookie token -> `Session`) and one `User` per logged-in user id.
  Sessions are also saved in the `sessions` table so they survive a restart.
- `Views` (`srvs/views.ts`, the global `views`): data shared by everybody (compressors, maintenance, logbook,
  photos, fills log, boats).
- `User` (`srvs/user.ts`): one per user, shared by all of the user's sessions (phone and laptop see the same
  data). It holds the member's account info, preferences, own tanks and fills, and an ongoing fill. The tanks and
  fills are loaded when first needed (`preloadCaches()` in the tanks and fills pages and the fill form).
- `Session` (`srvs/session.ts`): one per login. It holds the device class, color scheme and UI state (`eph`:
  selected tank, compressor, ship, photos waiting to be saved). Handlers get it as `ses`, the user as `ses.user`.
  The UI state and an ongoing fill are lost on a restart. All browser tabs of one login share the session, so
  `eph` holds only defaults (the selection a page or form opens with) and drafts. Which record or view a request
  is about comes with the request: the id in the url (`apiPost(…, id)`), the header select with `hx-include`
  (`e2e/tabs.spec.ts`).

Data is **read from SQL views** and **written to the tables**. After a write the handler reloads every cache
that shows the changed data (`views.reload(...)` and / or `ses.user.reloadCaches()`; a fill or tank save also
reloads the shared `fillslog`, which the compressor log and the fill form's hours prefill use). Each loaded list is checked with Zod. If a check fails, the old
data is kept and a warning is logged.

The cached lists and rows (`views.<key>.list`, `views.<key>.byId()`, `ses.user.tankList`, ...) are the cache itself, shared by all
sessions, so they are typed `readonly`: sort with `.toSorted()` or work on a copy. `User.info` and `User.prefs` are
replaced as a whole, never changed in place.

`Bun.cron` runs `hourly()` (`src/main.ts`), which deletes expired users and email links, expires sessions and
refreshes the caches (also the message of the day, `motds`).

Message of the day (`srvs/motd.ts`): rows of the `motd` table, read through `motd_view` (not yet expired). The
`audience` is a role: `staff` (staff and admin), `kuplero` (all members) or `demo`. Each audience sends its newest
message that is valid now, with the page content (`op=tab`), as the `motd` event (DOM-FLOW.md). What a member has
seen is the highest id per audience in `userprefs.misc`; the demo user (shared by all visitors, prefs not stored)
gets its message once per session (`ses.motdSent`). The texts are plain text. Staff and admins add and cancel
messages in the Staff section of the settings sidebar (`htmx/pages/settings/staff/`).

Settings and secrets are in `src/config.ts`, read from the env at startup: a change needs a restart (on the VM a
deploy, which sends the env files). Only the log level (`LOGLEVEL`; tslog levels: 2 debug, 3 info, 4 warn) can change
while the server runs: `SIGUSR1` switches between it and debug (info, if it already shows debug lines). A restart goes
back to `LOGLEVEL`.

Signals go to the server process only: `bun run loglevel` and `bun run stop` in dev, `kill -USR1 <pid>` otherwise (the
pid is in the startup log line), `./dc kill -s USR1 server` in `/opt/kuplator/deploy/<site>` on the VM. Don't use `pkill bun`:
`bun run dev` is a second bun process (the parent of the server). `SIGUSR1` kills it, which leaves the server running
in the background, and it passes `SIGTERM` on, so the server gets that one twice.

### Browser side

`DOM-FLOW.md` lists every listener, `hx-on` handler and `hx-live` expression, with diagrams of page load and dialogs.

- CSS is loaded in three cascade layers (`html/page.tsx`): `@layer beer-fix, beer, app`. `beer` is BeerCSS; `app` has
  everything of ours (`index.css`, `colors.css`, `animations.css`, `glass.css`, `app.css`) and beats BeerCSS's normal
  rules. BeerCSS marks its helper classes `!important`, and layers reverse `!important` (the earlier layer wins), so
  an `!important` in `app` always loses. The few rules that must beat a BeerCSS `!important` (the glass backgrounds)
  are in `important.css`, layer `beer-fix`, before `beer`. No `!important` anywhere else.
- Glass (`.glass`, blurred with `backdrop-filter` as `.frosted`) only on elements of bounded size: Safari (macOS and
  iOS) drops the blur on an element taller than about 16384 px. A table that can grow long goes in `<TableBox>`
  (`html/page.tsx`): the box carries the glass, is at most as tall as its column and scrolls the table; the table
  itself has no `glass` or `background`, its sticky thead and tfoot have `glass` of their own.
- `<body>` tells where the app's navigation bar is in `data-nav` (`side` or `bottom`): the css sets the height of
  `#main` and the columns from it. On load and on window resize it reports its width to the server
  (`/htmx/auth/browser?op=resize`), which picks the layout: mobile (one column, bottom bar), tablet, or large (two
  columns, side bar).
- The device class is also in `<body data-dev>`. What a page contains is decided on the server (`ses.isMobile`:
  columns, tabs, select items); how it looks is css on `body[data-dev='mobile']` (`<FieldSet flat>`,
  the height of `<ModalForm>`, in `app.css`). No media queries: the breakpoints are only in `bp`
  (`src/htmx/config.tsx`), and a change of class reloads the page. The dialog shells (`Modal`, `Palette`, popup)
  still pick their beercss position classes on the server, once per page.
- Two-column views (e.g. tanks on the left, fills on the right): clicking a tank card (`RCard`) sets `#select1`.
  The fill cards (`HCard`) and table rows (`.hrow`) only carry `data-tag1` / `data-tag2`. One `<LiveFilter>` per
  page (`htmx/lib/cards.tsx`) holds a `<style>` element whose single `hx-live` expression rewrites the css rule that
  hides what does not match the selects, and shows a list's `.nocard` when no card is left (a table has no such row:
  its "Total: 0" says it). The compressor log on the statistics page works the same way (rows tagged with the
  compressor in `data-tag2`, the compressor select is `#select2`). The "Total: n" under both tables is a css
  counter (`table.hrows`, `.hrow-total`, `app.css`): a hidden row does not count. A counter only counts what comes
  before it in the document, so the fill count in the header's Fill button, above the cards, is an `hx-live`
  `liveCount()` (`countShown()` in `local.js`: it counts the cards and rows whose tags match the selects, the same
  rule as the css, without asking the browser for layout). The counter's number is in no DOM or accessibility
  API: tests cannot read it, and a screen reader says only "Total:".
- On mobile the header has no room for an Add button: the second select (`SelectStr` with `launch`) gets a last
  item "New" that opens the add dialog (`launchFromOptions()` in `local.js`). The select then goes back to its
  previous choice, so the filter does not change, and an `hx-post` on the select skips "New" with a trigger filter.
- hx-live re-runs **every** expression on the page after any DOM change or input, so don't give each card or row
  an expression of its own: the cost grows with the number of rows.
- Theme (light/dark/auto) and background blur/opacity are handled in `public/js/local.js` and the palette settings.
  A change of the system theme is reported to the server only on the app pages (`onPageLoad()` gets the url; the
  public pages pass none).
- Photos for the logbook are scaled down in the browser before upload. The server converts them to webp, makes a
  thumbnail and stores them under `<baseDir>/www/photos/`.
- Messages and errors arrive in the `HX-Trigger` header (`note` event) and show in a snackbar. Its `sub` says
  what happens after the delay (`handleSnackbar` in `local.js`): nothing (`note`, `error`), log out (`logout`:
  no rights, from `hxFatal`) or reload the page (`reload`: server restarted).
- DOM ids that are referenced from another file are listed in `src/dom.ts`: `id={ID.main}` on the element,
  `sel(ID.main)` in a reference. An element gets an id only when something needs to find it. Form fields get
  `f-<name>` for their label; refer to a field by name. `local.js` has no ids of its own, it gets selectors as
  arguments. `bun run check:dom` checks the rules.
- A modal GET returns one outermost element with the id `modal-form`: `<ModalForm>` (a form) or `<ModalBody>`
  (`dialogs/modal.tsx`). The popup (`#popup`, content `#popup-form`) can open on top of the modal: the tank
  picker of the fill form does so, and a picked tank replaces only the form's `#fill-tank`, so the form keeps
  what was typed in it.
- Dialogs (modal, popup, logout, palette) are native dialogs that BeerCSS only styles (`dialog[open]`). An opener
  has `data-dialog="#id"` (a click listener in `local.js` calls `showModal()`), code calls `openDialog()`. They
  close natively: Esc, the back gesture on Android, `closedby`, buttons with `command="close"` /
  `"request-close"`, and `closeDialog()` from code. Not BeerCSS `data-ui` / `ui()`: it toggles `.active`, which
  outlives a close by the browser and keeps the dialog shown. The sidemenu is a native popover (`popovertarget`), opened and closed by the browser only.
- Back closes the open dialog, also on iOS where a back swipe is a history step (`dialogHistory()` in `local.js`):
  while any dialog is open there is one extra history entry. Going back pops it and closes the dialogs, and a
  dialog closed another way pops it with `history.back()`. The htmx history restore that the pop would start is
  cancelled (`htmx:before:history:restore`). The entry's state is `{htmx: true, dialog: true}`: htmx replaces
  any state without `htmx: true` after a request, which would drop the `dialog` mark.
- The js and css urls in `<head>` end with `?v=<runID>` (`html/page.tsx`): after a restart (a deploy) the browser
  reloads the page and fetches the new files instead of using cached ones.

## End-to-end tests

Playwright tests in `e2e/` (config in `playwright.config.ts`) run on a database of their own: each run makes
`e2e/e2e.db` anew with `../sql/sqlite/create_db.sh` (schema, seed and fake data; not committed, and kept until the
next run for a look after a failure), so tests may create data freely. The tests that read or change the database
directly use it through `node:sqlite` (`sql()` in `e2e/mail.ts`, as Playwright runs under Node). Each test runs in three projects: Chromium on a laptop, and WebKit (Safari's engine)
on an iPhone and an iPad, since the device class decides the layout.

The run starts its own servers and stops them afterwards; `bun run dev` is not needed:

- **Mailpit** (`brew install mailpit`; on a Docker host `./dc --profile dev up -d mailpit`), a local mail
  catcher: it accepts all mail and delivers none. The tests read the signup and reset mails from its API; its inbox
  is at http://localhost:8025.
- **the app on port 4001**, with `SMTP_HOST` / `SMTP_PORT` pointing to Mailpit (they win over the inherited env). All tests
  run against it, so test mail never reaches the real SMTP account.
- **the app on port 4002** with a closed mail port, for "mail service is unavailable".

Both app servers send the Content-Security-Policy of the sites, read from `e2e/csp.txt` (env `CSP`, `pageCsp` in
`src/config.ts`): a handler the sites block, like an inline `onclick`, fails the tests too. `bun run dev` sends no
CSP. `e2e/csp.txt` is kept equal to the policy the sites' nginx sends (the ops repository's sync refuses a
difference). A server already listening on one of these ports is used as it is, and then has the CSP only if it was
started with it, and its own database: set `E2E_DB_FILE` to that database for the run.

```bash
bun run e2e                                   # all tests, all projects
bun run e2e e2e/session.spec.ts --project desktop-chromium
bun run e2e --ui                              # pick and watch tests in a browser
```

The signed-in tests log in as the seed users (`kuplero@tes.ti`, `admin@tes.ti`) with the password `E2E_PW` (or
`TEST_PW`) from `../sites/.env.common`, and as the demo user with `DEMO_PW`; the signup tests need `KUPLERO_SECRET`. Mail tests make their own users and never change
the seed users' passwords. One test uses the real SMTP account, only when asked (about one mail a run):
`E2E_SMTP=1 E2E_SMTP_TO=<address of a dev DB account you read> bun run e2e --grep @smtp --project desktop-chromium`
(it requests a reset link from your `bun run dev` on port 4000, or `E2E_SMTP_URL`).

To keep your own dev clicking off the real account too, set `SMTP_HOST=localhost` and `SMTP_PORT=1025` in
`../sites/.env.local` and run Mailpit (`brew services start mailpit` uses its defaults, which need
`MP_SMTP_AUTH_ACCEPT_ANY=1 MP_SMTP_AUTH_ALLOW_INSECURE=1`; or run it as in `playwright.config.ts`). Results and the html report go to `e2e/results` and `e2e/report`, which are not committed:
their traces contain the typed password. After a Playwright upgrade, `bunx playwright install chromium webkit`.

### Against a VM site

The usual run is local (`bun run e2e`, above). `bun run e2e:dev` runs the same tests against dev
(`E2E_URL=https://dev.vode.iki.fi`) and starts no local servers. It needs nothing else: the tests that read the DB
(`email`, `motd`, `motd-live`) or the mails (`email`) skip, since dev's DB and Mailpit are on the VM
(`needDb()` / `needMail()` in `e2e/mail.ts`; they never fall back to the local ones).

**The full set, on demand:** `bun run e2e:dev:full` (`E2E_FULL=1`) runs those too: the tests read and change dev's
database with `sqlite3` over ssh, and read its Mailpit through a tunnel. Only for dev, which sends its mail to Mailpit,
never for a site that uses the real SMTP account.

1. **On the VM (done):** dev's Mailpit runs (`./dc --profile dev up -d mailpit` in `/opt/kuplator/deploy/dev`), and
   `sites/.env.dev` has `SMTP_HOST=mailpit`, `SMTP_PORT=1025` (the server reaches it on the `kupla` network). All dev mail
   lands there.
2. **In `../sites/.env.local`:** `E2E_DB_SSH=<ssh host>:<path of dev's database file on the VM>` (`sql()` in
   `e2e/mail.ts` runs `ssh <host> sqlite3 <path>`; the ssh user needs write access to the file and its directory,
   for the WAL files, and the VM needs `sqlite3`), and `E2E_KUPLERO_SECRET=<dev's signup secret>` (encrypted). Used
   only with `E2E_FULL=1`.
3. **A tunnel to dev's Mailpit, while the tests run** (stop a local Mailpit first: the tunnel needs port 8025):
   ```bash
   ssh -N -L 8025:127.0.0.1:8025 vode.iki.fi
   ```
4. `bun run e2e:dev:full`. "Mail service down" still skips: it tests the local app on port 4002.

**Rate limit.** nginx limits logins per address (the ops repository's `nginx/kuplator-common`): one run fits in
dev's burst, a second one soon after gets 429. An address listed in `/etc/nginx/e2e-clients.conf` on the VM
(`<ip> 1;`, not in git) has no limits on dev. `~/dev/my/vm/nginx/my-address.sh` (run on the laptop) shows the list
and your current address; when it changes or you are elsewhere: `my-address.sh add <name of the place>`, later
`remove <address>`. The photo site's statistics
(photosite's `tools/stats.sh`) leave out the visits from the same addresses.

| Spec                 | Covers                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------- |
| `public.spec.ts`     | login redirect, wrong password, links between the public pages, Demo button             |
| `session.spec.ts`    | member and admin login, logout, the logout dialog                                       |
| `dialogs.spec.ts`    | modal, popup, appearance, logout, side popover: close with button / Esc / back; Forward |
| `tanks.spec.ts`      | save a tank, duplicate name refused, delete (confirm cancelled, then accepted)          |
| `filters.spec.ts`    | tank / compressor / service / boat selects, compressor log filter                       |
| `email.spec.ts`      | signup and reset mails, used / expired links, reset ends sessions, mail service down    |
| `tankpicker.spec.ts` | the tank picker over the fill form, save and edit a fill of a club tank, Cancel         |
| `checks.spec.ts`     | label click focuses its field, login page theme change, admin user search               |
| `tabs.spec.ts`       | two tabs of one login: log entry, issue, admin user, Tank button, stats, view toggle    |
| `demo.spec.ts`       | read-only demo user: a select and the tank picker work, a fill and a tank are refused   |
| `motd.spec.ts`       | staff page refused to members, message form checks, schedule and cancel a message       |
| `motd-live.spec.ts`  | a staff message: once per session, again until tapped away, never to members            |

`e2e/helpers.ts` has the shared steps. Three things every test needs: `gotoPage()` waits for the htmx content
(a click before it would hit an element that is about to be replaced); a dialog that the test types into is
opened with `openDialog()`, which waits until it is open; and a save waits for its dialog to
close completely (`waitDialogGone()`), or the dialog's `history.back()` cancels the next navigation. The three projects run at the same time as the same user, so test data gets unique names.
A fourth project, `motd-live`, runs `motd-live.spec.ts` on desktop Chromium after the other three: its message
of the day would pop up over them. `--project motd-live --no-deps` runs it alone.

## Project structure

```
server/
  AJAX-FLOW.md       the request flow in detail, with a diagram
  DOM-FLOW.md        the browser side: page load, dialogs, server events, all hx-on / hx-live listeners
  public/            css, js (htmx, hx-live, beer, local.js), icons, svg (sources of icons/sprites.svg)
  utils/             check-dom.ts, sprites.ts, iconfont.sh, healthCheck.js (container health check), build helpers
  src/
    index.ts         entry point: startup, then Bun.serve routes
    main.ts          startup/shutdown, global db/auth/views, hourly job
    config.ts        settings and secrets, from the env
    dom.ts           registry of DOM ids used across files
    types.ts         app-wide value sets (themes, views, tank pools) with their guards; imports nothing
    db/              Drizzle schema + relations, types, Zod validation, special ids, small query helpers
    html/            full pages: page shell, app bar (appbar.tsx), top bar, snackbar
    dialogs/         modal frame, popup, sidemenu, logout dialog
    htmx/
      ctrl/          request dispatch (hxGet, hxPost, hxPublic), op tables (pages.ts collects, ops.ts looks up),
                     typed URLs (urls.ts), browser reports (browser.ts)
      lib/           shared components (cards, inputs, controls, camera) and response helpers
      pages/         one folder per page, named as its URL: tanks, fills, comps, logs, stats,
                     settings (user, staff, admin). In each: ops.tsx (op table and POST functions),
                     index.tsx (the page), modals.tsx (forms and popups), cards.tsx (cards and lists)
      public/        login, signup, password reset, about
    srvs/            Auth, Views (shared caches), User, Motd, email
    lib/             logger, error handling and utilities
sql/                 database schema (sqlite/), seed data and setup scripts
sites/               docker-compose.yml and dc for the VM sites; the env files (links, not in git)
```

## Database

`../sql` is the source of truth for the database, one SQLite file per site:

- `sqlite/NN_*.sql`: run in name order by `sqlite/create_db.sh` on a new file: `10_tables.sql` (tables, indexes,
  CHECKs for the value lists), `20_triggers.sql` (`updated_at`, placeholder rows), `30_views.sql`, `40_special.sql`
  (placeholder rows, club assets and the first admin, in every database). Edited by hand.
- `sqlite/seed.ts`: the CSV files of `seed_data/` (the e2e test users, a few log entries) and the generated fake data,
  for local, dev, demo and the e2e runs.
- `sqlite/site_db.sh`: a site's database (`make <site>`); `sqlite/set_admin.ts`: the first admin's name, email and
  password from the env (site_db.sh runs it; prod requires them).

Ids start at 1001. Ids below that are placeholder rows (`sqlite/40_special.sql`: the club pseudo user and the
"(removed)", "(guest tank)" and "(club tank)" tanks; the tanks are stored as deleted to keep them out of the
registry). Neither the pseudo user nor the first admin (1001) has a password in git (`pw_hash` '!', which no password
matches); set_admin.ts sets the admin's. 0 is never in the database (`CHECK (id <> 0)`); in code it means "new" or
"nothing selected". Tanks and users are soft-deleted, so fills keep their history: fill lists mark a deleted tank
"(deleted)" (`tank_deleted` in the fills views, false for the placeholders), and the expired filter report
(`filter_expired_view`) includes them.

The Drizzle schema in `src/db/schemas/` mirrors the database (written by hand, views declared `.existing()`): if you
change a table or a view in `sqlite/`, update `schema.ts` too. In particular, keep NULL / NOT NULL columns in sync, or
the Zod check will reject the data; `bun run check:views` compares them with a fresh seeded database.

To change a view in a database that already has data (the VM): `DROP VIEW` and `CREATE VIEW` it again from
`30_views.sql` with `sqlite3` on the site's file, then restart the server. There is no migration path for table
changes yet.

There are no database users or grants: the app is the only user of the file (see "VM sites" for who can read it).
The database itself refuses changes to rows below id 100 (the placeholders), except a user's password (triggers
`keep_*_placeholders`), id 0, values outside the value lists, and broken foreign keys.

## Licence

MIT, see `../LICENSE`. The vendored browser libraries keep their own licences: htmx and hx-live (`public/js`)
0BSD, BeerCSS (`public/js`, `public/css`) MIT. The dependencies (`bun.lock`) are under MIT, ISC, Apache-2.0,
BlueOak-1.0.0, 0BSD and MIT-0. The Material Symbols fonts (Apache-2.0) and the images are not in the repository.
