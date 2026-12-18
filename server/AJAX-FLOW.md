# AJAX call flow: `/htmx/auth/:ep`

How an htmx request travels from the browser through `Bun.serve` to a page handler and back.
The public routes (`/htmx/pub`, `/htmx/deep`) and full page loads are not covered here. What happens in the browser
(listeners, dialogs, the events the server sends) is in [DOM-FLOW.md](DOM-FLOW.md).

The diagram is [Mermaid](https://mermaid.js.org): it renders on GitHub/GitLab, in VS Code (Markdown preview with a
Mermaid extension), JetBrains IDEs and at <https://mermaid.live>.

## Flowchart

The numbers refer to the steps below the diagram.

```mermaid
flowchart TD
  req(["Browser: htmx request"]) --> ses{"1 session?"}
  ses -->|no| bye["bye()"]
  ses -->|GET| get["2 hxAuthGet"]
  ses -->|POST| post["2 hxAuthPost"]
  get --> run["3 runGet / runPost"]
  post --> run
  post -->|logout| out["hxLogout"]
  get -.->|stale run id| stale["HX-Refresh (GET) / reload snackbar (POST)"]
  post -.->|stale run id| stale
  stale --> res
  run --> fn["4 handler"]
  fn -->|HxResult| bar["5 GET only: app bar, url"]
  fn -->|HxResult| res["6 toResponse"]
  bar --> res
  out --> res
  bye --> res
  get -.->|hxErr| res
  post -.->|hxErr| res
  run -.->|hxErr| res
  res -->|Response| done(["7 Browser: swap, events"])
  get -.->|hxFatal| res
  post -.->|hxFatal| res
  done -.->|HX-Location| req
```

Solid lines are the normal path, dotted lines the error paths and the follow-up request.

> Note: the GET path is sync after the dispatcher, so all JSX components can return strings. They read the database directly: `bun:sqlite` is synchronous (`srvs/view.ts`). The POST path is async.

| Step | Where                              | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `index.ts`, route `/htmx/auth/:ep` | `auth.getUserSession(req)` resolves the `Kuplator-ses` session cookie to a `Session` (`ses`, with the shared `ses.user`). No session: `toResponse(bye(msg))`, which ends the session in the browser.                                                                                                                                                                                                                                                                                                                   |
| 2    | `ctrl/hxGet.ts`                    | `hxAuthGet` wraps `authGet` in try/catch (a throw becomes `hxErr('int')`). Checks: unknown path gives `hxErr('path')`, admin page without admin rights or staff page without staff rights gives `hxFatal('auth')`, a page from an earlier server process (`isStalePage(req)`, see Notes) gets `HX-Refresh`. `fills` with `op=tab/refresh` on a non-mobile device is redirected to `tanks`. Builds `GetProps`.                                                                                                          |
| 2    | `ctrl/hxPost.ts`                   | `hxAuthPost` wraps `authPost` the same way. A page from an earlier server process gets the reload snackbar and the form is not applied (logout is exempt). `readForm(req)` (unparsable body gives `hxErr('form')`), builds `PostProps`. `ep === 'logout'` goes to `hxLogout`. Unknown path, admin page without admin rights or staff page without staff rights gives `hxFatal`. The read-only demo user gets `hxErr('demo')` for any POST not in `viewPosts` (selects, tank picker, browser reports).                  |
| 3    | `ctrl/pages.ts`, `ctrl/ops.ts`     | `pageOps[ep]` is the page's op table. `runGet` picks `ops.get[op]`; `runPost` picks `ops.post[op]`, and if that is a table of sub-actions, `[act]`. Nothing found: `hxErr('unknown')`.                                                                                                                                                                                                                                                                                                                                 |
| 4    | `pages/<page>/ops.tsx` and others  | The handler. GET renders JSX from the SQL views and returns `hxOk(html, ...headers)`; a modal GET returns one element (`ModalForm` or `ModalBody`). POST reads the form, writes to the db and returns `hxMsg` / `hxStore` / `hxOk`, or `hxErr` / `hxFieldErr`.                                                                                                                                                                                                                                                         |
| 5    | `ctrl/hxGet.ts`                    | GET only, ok results only: `op=tab` adds the app bar as a partial; `op=refresh` or a redirect adds `hdr.replace(ep)`.                                                                                                                                                                                                                                                                                                                                                                                                  |
| 6    | `lib/response.tsx`                 | `toResponse(result)`. Error: no body, `result.status`, `HX-Reswap: none`, the result's own headers, and the error snackbar if `msg` is not empty. Ok: body = `main` + `partial`, status 200 with a body and 204 without, message snackbar if `msg`. All `HX-Trigger` headers are merged into one. The snackbar's `sub` is `logout` for `hxFatal` (logs the user out), `reload` for code `reload`, else `error`.                                                                                                        |
| 7    | browser (htmx, `local.js`)         | The body is swapped into the request's target (or `HX-Retarget`), `<hx-partial>` elements elsewhere. `HX-Trigger` fires `note` (snackbar; its `sub` is `note`, `error`, `logout` or `reload`, which sets the delay (`snackDelays` in `local.js`), and `handleSnackbar` logs out or reloads the page after it), `motd` (message of the day, only with `op=tab`), `setdata` (theme dialog) or `fielderror` (form field). `HX-Location` starts a follow-up `GET ?op=refresh` into `#main`; `HX-Refresh` reloads the page. |

## Data types

From `src/htmx/types.ts` and `src/htmx/ctrl/ops.ts`.

```ts
// in: what a handler receives
interface GetProps {
  ep: string
  ses: Session // per session state; ses.user is shared by the user's sessions
  params: URLSearchParams
}
interface PostProps extends GetProps {
  req: Bun.BunRequest
  form: BunFormData
}

// the op tables
type GetHandler = (props: GetProps) => HxResult | Promise<HxResult>
type PostHandler = (props: PostProps) => HxResult | Promise<HxResult>
type PostActs = Record<string, PostHandler> // sub-actions: ?op=account&act=passwd

interface PageOps {
  get: Record<string, GetHandler>
  post: Record<string, PostHandler | PostActs>
}

type Pages = typeof pageOps // gives apiGet() / apiPost() their allowed ep / op / act names

// out: what a handler returns
type HxOkResult = {
  ok: true
  main?: JSX.Element // html for the request's target
  partial?: JSX.Element // <hx-partial> elements for other parts of the page
  msg?: string // snackbar message
  headers?: string[][] // from the hdr.* helpers
  status?: number // default 200 with html, 204 without
}
type HxErrResult = { ok: false; code: HxErrorCode; status: number; msg: string; headers?: string[][] }
type HxResult = HxOkResult | HxErrResult
```

| Step                         | Input                               | Output                                    |
| ---------------------------- | ----------------------------------- | ----------------------------------------- |
| `auth.getUserSession(req)`   | `Bun.BunRequest`                    | `{ ok: true, data: Session }` or an error |
| `hxAuthGet` / `hxAuthPost`   | `req`, `ep: string`, `ses: Session` | `Promise<Response>`                       |
| `readForm(req)`              | `Bun.BunRequest`                    | `BunFormData \| undefined`                |
| `runGet(ops, props)`         | `PageOps`, `GetProps`               | `Promise<HxResult>`                       |
| `runPost(ops, props)`        | `PageOps`, `PostProps`              | `Promise<HxResult>`                       |
| handler `fn(props)`          | `GetProps` / `PostProps`            | `HxResult \| Promise<HxResult>`           |
| `hxOk` / `hxMsg` / `hxStore` | html or message, `hdr.*` headers    | `HxOkResult`                              |
| `hxRemoved(msg)`             | message                             | `HxOkResult`, 200: the row deletes itself |
| `hxErr(code, detail?)`       | `HxErrorCode`, subject or error     | `HxErrResult`                             |
| `hxFieldErr(field, code)`    | field name, `HxErrorCode`           | `HxErrResult` (no `msg`, own header)      |
| `hdr.retarget` / `hdr.data`  | `DomId` (`ID.*` in `src/dom.ts`)    | header: `string[]`                        |
| `toResponse(result)`         | `HxResult`                          | `Response`                                |
| `hxFatal(code)`              | `HxErrorCode`                       | `HxErrResult` (`fatal`: logs out)         |

## Notes

- **Every request carries the server run id of its page.** `runID` (`main.ts`) is new for each server process.
  A full page has it in `<body data-run>` (`html/page.tsx`), and a `htmx:config:request` listener in
  `public/js/local.js` sends it back in the `X-Run-Id` header. `hxGet` / `hxPost` compare it (`isStalePage`): a
  page rendered before a restart would act on session state the server no longer has (selected tank, ongoing
  fill, pending photos), so a GET answers `HX-Refresh` and a POST answers the `reload` snackbar without applying
  the form. Logout skips the check. The check comes after the session check, so a request without a session
  still gets `bye()`.
- **A typical save is two round trips.** The POST returns `hxMsg(..., hdr.location('tanks'))` with no body, and
  `HX-Location` makes htmx issue a second request, `GET ?op=refresh`, which re-renders `#main`.
- **Field errors skip the snackbar.** When an error belongs to one field the user can fix, the handler returns
  `hxFieldErr(field, code)`: errors that are not about one field (db, network, permissions), a wrong login (marking
  a field would tell which one was wrong) and requests a normal user cannot make (hidden ids, tampered values)
  stay in the snackbar with `hxErr`. `hxFieldErr('email', 'reserved')` returns an `HxErrResult` with an empty
  `msg`, the status of the code (as `hxErr`: 409 for `reserved`, 400 for `form`), and an `hdr.fieldError(...)`
  header. `toResponse` sends an error result's own headers and adds the error snackbar only when `msg` is not
  empty. The `fielderror` trigger has no `target`, so htmx dispatches it on the element that sent the request; the
  listener in `public/js/local.js` finds the field by its name in that element's form (the first radio of a
  group), calls `setCustomValidity(msg)` and `reportValidity()`, and clears the error on the next edit of that
  field (an input with a custom validity blocks form submit). Without such a field it sends a `note` to the error
  snackbar (the trigger carries its selector as `sb`), so the error is never lost. Zod failures still go to the
  snackbar: they name db columns, not form fields.
- **GET and POST reject a bad path differently.** GET returns `hxErr('path')` (snackbar, session kept), POST returns
  `hxFatal('path')` (session ended).
- **The `browser` table is POST-only in practice.** It is in `pageOps` but not in `appPages`, so `isAuthEpName`
  rejects it on GET.
- **Targets in headers are registry ids.** `hdr.retarget(id)` and `hdr.data(id, ...)` take a `DomId` from
  `src/dom.ts` (`hdr.retarget(ID.modalForm)`) and add the `#` themselves; `hdr.location` always targets `ID.main`.
  `hdr.fieldError` takes a field name, because a form field is referred to by name, not by id.
- **A modal GET returns one outermost element with the id `modal-form`**: `<ModalForm>` (a form) or `<ModalBody>`.
  The button that opens the dialog swaps it in with `hx-target="#modal-form"`, and a later request from inside the
  dialog can replace the whole content with `hdr.retarget(ID.modalForm)`.
- **`HX-Source` is not used any more.** the photo upload now gets the field name in its url (`&field=camera`).
- `pick()` in `ctrl/ops.ts` looks at own keys only, so `?op=toString` finds nothing.
