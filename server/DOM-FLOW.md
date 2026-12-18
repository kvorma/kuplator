# DOM event flow: listeners, `hx-on` and `hx-live`

What runs in the browser and when: page load, dialogs, the events the server sends, and every listener on the
page. The request side (from the browser to a handler and back) is in [AJAX-FLOW.md](AJAX-FLOW.md).

There are five mechanisms, and each element usually uses one or two of them:

| Mechanism            | Written as                                           | Runs                                                         |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| htmx request         | `hx-get` / `hx-post` + `hx-trigger`, `hx-target`     | on the trigger event (default: click, change for inputs)     |
| `hx-on` handler      | `hx-on="event [from:x] [delay:t] -> code"`           | on that event; several lines = several handlers              |
| `hx-live` expression | `hx-live="code"`, `hx-live:text`, `hx-live:hidden` … | again after **any** DOM change or input on the page          |
| Native dialog        | `data-dialog="#dialog"`, `command="close"`           | `local.js` click listener: `showModal()`; the browser closes |
| `local.js`           | plain functions and `document` listeners             | called from `hx-on` strings, or global listeners             |

Native popovers (`popover` + `popovertarget`) are opened and closed by the browser itself: the side menu and the
snackbars.

The diagrams are [Mermaid](https://mermaid.js.org), as in AJAX-FLOW.md.

## Page load

```mermaid
flowchart TD
  full(["1 Full page load: hxAuthFullPage"]) --> init["2 body load: onPageLoad()"]
  full --> size["3 body load, window resize: POST browser?op=resize"]
  size -.->|device class changed| refresh["HX-Refresh: page reloads"]
  full --> main["4 #main load (100 ms): GET ?op=tab"]
  tab(["Tab click: GET ?op=tab, push url"]) --> swap
  main --> swap["5 swap #main, hx-partial: #appbar, header slots"]
  swap --> proc["6 #app htmx:after:process: .glass gets .frosted"]
  swap --> live["7 hx-live: every expression runs again"]
```

| Step | Where                          | What happens                                                                                                                                                                                                                       |
| ---- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `html/index.tsx`, `page.tsx`   | The page shell: `<body>` with `data-nav`, `data-dev`, `data-run`, the app frame, the dialogs (sidemenu, logout, palette, `#modal`, `#popup`) and the two snackbars. `#main` holds only "Loading..".                                |
| 2    | `page.tsx` → `local.js`        | `onPageLoad(theme, …)`, once per page: `ui('mode', theme)`, a `matchMedia` listener that follows the system color scheme in "System" mode (and reports it, `browser?op=theme`), and `dialogHistory()` (see Dialogs).               |
| 3    | `page.tsx` → `ctrl/browser.ts` | `hx-trigger="load, resize from:window delay:200ms"` posts `window.innerWidth`. A new device class answers `HX-Refresh`, so the page is rendered again for it.                                                                      |
| 4    | `html/index.tsx`               | `#main` has `hx-trigger="load delay:100ms"` and fetches the page content. `#spinner` (the logo) is the indicator.                                                                                                                  |
| 5    | htmx                           | The answer replaces `#main`; its `<hx-partial>` elements replace `#appbar` (tab switch) and fill the header slots `#hspaceL1` … `#hspaceR2` (`MutateHeader`). A tab click (`TabH`, `appbar.tsx`) does the same with `hx-push-url`. |
| 6    | `page.tsx` (`App`)             | `htmx:after:process` on `#app`: every `.glass` element gets `.frosted` when the blur slider (`#blur-keeper`) is above 0.                                                                                                           |
| 7    | hx-live                        | After the swap, and after every later DOM change or input, all `hx-live` expressions run again: the list filter, the selected tank card, the fill count, the add/edit icon (tables below).                                         |

## Dialogs

`#modal` holds forms, `#popup` opens over it (the tank picker, quick forms). The logout and palette dialogs stay in
the page. All four are native dialogs opened with `showModal()`; BeerCSS only styles them (`dialog[open]`), its
`data-ui` / `ui()` is not used for dialogs. The side menu is a native popover.

```mermaid
flowchart TD
  opener(["1 Opener click: data-dialog='#modal' + hx-get"]) --> open["2 local.js: showModal()"]
  opener --> content["3 GET: answer replaces #modal-form"]
  open --> push["dialogHistory: pushState {htmx: true, dialog: true}"]
  content --> edit["4 user edits, hx-live runs"]
  edit --> submit["5 submit: hx-post"]
  submit -->|status under 400| close["6 htmx:finally:request + 300 ms: closeDialog()"]
  submit -.->|hxErr| snack["note: error snackbar, dialog stays open"]
  submit -.->|hxFieldErr| invalid["fielderror: error on one field"]
  close --> closed["7 close event: placeholder back (data-placeholder)"]
  esc(["Esc, close request, Cancel"]) --> closed
  back(["Back gesture with a dialog open"]) --> pop["popstate: close every open dialog"]
  pop --> closed
  closed --> pull["dialogHistory: history.back() pops the entry"]
```

| Step | Where                                                              | What happens                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `AddButton`, `EditButton`, `FillButton`, `SvgIcon`, settings links | One element carries both `data-dialog="#modal"` (open) and `hx-get` + `hx-target="#modal-form"` + `hx-swap="outerHTML"` (content). A card or table click (`cards.tsx`, `fills/table.tsx`) and the "New" select item (`launchFromOptions`) do the same in code: `openDialog('#modal', path, '#modal-form')`.                   |
| 2    | `local.js`                                                         | One `document` click listener: the closest `[data-dialog]` opens with `showModal()`, which focuses the dialog at once (the browser restores the focus on close). htmx focuses an `[autofocus]` field of the content after its swap.                                                                                           |
| 3    | htmx                                                               | The answer is one element with the id `modal-form` (`<ModalForm>` or `<ModalBody>`), so the next opener finds the target again.                                                                                                                                                                                               |
| 5    | `ModalForm`                                                        | The form posts to the op given as `post`. A popup form (`QuickForm`) posts and closes on `submit`.                                                                                                                                                                                                                            |
| 6    | `ModalForm`, `DeleteButton`, tank picker rows                      | `htmx:finally:request from:self` (+ `delay:300ms` for forms) closes with `closeDialog()` only on success. The tank picker closes after the swap: closing first would empty the dialog and the clicked row with it.                                                                                                            |
| 7    | `Modal`, `QuickModalPortal`, browser                               | Every close goes through the native `close`: Esc, Android back, `closedby`, `command="close"` / `"request-close"` buttons, `closeDialog()`. `#modal` and `#popup` put their placeholder back on their `close` event (`insert('into', …)`).                                                                                    |
| —    | `local.js` `dialogHistory()`                                       | While any dialog or popover is open there is one extra history entry, so the iOS back swipe closes the dialog instead of leaving the page. A `MutationObserver` on `open` and the `toggle` event keep it in step (50 ms debounce); `popstate` closes the dialogs; `htmx:before:history:restore` is cancelled for these steps. |

Open from code with `openDialog(selector, path?, target?)`, close with `closeDialog(selector)` (closing a closed
dialog does nothing), or with a button `commandfor="<id>" command="close"`. Not with BeerCSS `data-ui` / `ui()`:
its `.active` would outlive a close by the browser and keep the dialog shown.

## Events the server sends

`toResponse()` merges them into one `HX-Trigger` header (AJAX-FLOW.md, step 6). htmx dispatches each on the element
named in its `target`.

| Event        | Built by                                             | Target                     | Handler                                                                                                                                                                                                                                                             |
| ------------ | ---------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `note`       | `hxMsg`, `hxErr`, `hxFatal`                          | `#sb-message`, `#sb-error` | `snackbar.tsx` → `handleSnackbar()`: shows the popover for the delay of its `sub` (`snackDelays` in `local.js`: `note` 3 s, `error` 5 s); then `sub: 'reload'` reloads, `'logout'` logs out. An open dialog still showing its placeholder is closed first.          |
| `note`       | (same, on the public pages)                          | `#sb-error`                | `htmx/public/components.tsx`: the login form shakes (`class.add('shake')`).                                                                                                                                                                                         |
| `motd`       | `hdr.motd(msgs)` in `hxGet.ts`, with `op=tab` only   | `#sb-motd`                 | `snackbar.tsx` → `showMotd()`: one `<p>` per text (`textContent`), shown at the top for 20 s or until tapped (a tap also posts `browser?op=motd`, stored as seen). Its own event, so it never collides with a `note` of the same answer. Texts from `srvs/motd.ts`. |
| `fielderror` | `hxFieldErr(field, code)`                            | the element that sent it   | `local.js`: finds `[name=field]` in its form, `setCustomValidity(msg)` + `reportValidity()`, cleared on the next input of that field; no such field: a `note` to the error snackbar (`sb`).                                                                         |
| `setdata`    | `hdr.data(ID.themeHub, ses.bg)` after a theme change | `#theme-hub`               | `palette.tsx` → `updatePalette()`: the background of the new color scheme (light and dark have their own) goes to the palette inputs and the page's css variables (`--blurvalue`, `--refraction`, `--bg-url`, `.frosted`).                                          |

Other headers: `HX-Refresh` reloads the page (device class change, a page from an earlier server process),
`HX-Location` fetches `?op=refresh` into `#main` (`hxStore` after a save), `HX-Retarget` / `HX-Reswap` change where
an answer goes.

## Global listeners (`local.js`)

| Listener                                         | Set up by         | What it does                                              |
| ------------------------------------------------ | ----------------- | --------------------------------------------------------- |
| `document` `htmx:config:request`                 | load of local.js  | adds `X-Run-Id` (from `<body data-run>`) to every request |
| `document` `fielderror`                          | load of local.js  | server-side field error (above)                           |
| `document` `click`                               | load of local.js  | an element with `data-dialog` opens that dialog           |
| `matchMedia('(prefers-color-scheme: dark)')`     | `onPageLoad()`    | follows the system scheme in "System" mode, reports it    |
| `window` `popstate`                              | `dialogHistory()` | closes dialogs on back, steps over stale dialog entries   |
| `document` `htmx:before:history:restore`         | `dialogHistory()` | cancels the htmx page restore for dialog history steps    |
| `MutationObserver` (`open`), `document` `toggle` | `dialogHistory()` | adds or removes the dialog history entry                  |

The functions called from `hx-on` strings: `openDialog`, `closeDialog`, `handleSnackbar`, `showMotd`, `launchFromOptions`, `countShown`,
`filterCss` (with `filterTag`, `filterMatch`), `updatePalette`, `resizeImage`, `preferredMode`, `onPageLoad`. They get their selectors as arguments;
`local.js` has no ids of its own (`bun run check:dom`).

No inline `on*=` attributes (`onclick`, `onchange`): the Content-Security-Policy of the nginx sites
(`script-src 'self' 'unsafe-eval'`) blocks them, while `hx-on` runs through htmx's eval, which it allows. The e2e app
servers send the same CSP (read from `e2e/csp.txt`, `pageCsp` in `config.ts`), so the tests catch a blocked handler;
the dev server (`bun run dev`) sends none. Use `hx-on:click="..."`
or `hx-on="event -> ..."`.

## `hx-on` handlers

| Element (file)                               | Event                              | Effect                                                                     |
| -------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| `<body>` (`page.tsx`)                        | `load`                             | `onPageLoad()`                                                             |
| `#app` (`page.tsx`)                          | `htmx:after:process`               | `.frosted` on `.glass` elements                                            |
| snackbars (`snackbar.tsx`)                   | `note`                             | text, code, `handleSnackbar()`                                             |
| `#sb-motd` (`snackbar.tsx`)                  | `motd`                             | `showMotd()`; a tap hides it (`hx-on:click`) and posts `browser?op=motd`   |
| login form (`public/components.tsx`)         | `note from:#sb-error`              | shake animation                                                            |
| `#modal`, `#popup` (`dialogs/`)              | `close`                            | reset their content (the placeholder)                                      |
| `ModalForm`, `DeleteButton` (`modal.tsx`)    | `htmx:finally:request from:self`   | `closeDialog('#modal')` on success                                         |
| tank picker rows (`tankPicker.tsx`)          | `htmx:finally:request from:self`   | `closeDialog()` of the picker's dialog on success                          |
| `QuickForm` (`popup.tsx`)                    | `submit from:form`                 | `closeDialog('#popup')`                                                    |
| password form (`settings/accountFields.tsx`) | `htmx:after:request delay:300ms`   | `this.reset()` on success                                                  |
| fills table (`fills/table.tsx`)              | `click`                            | a cell with `data-id` opens the fill in `#modal`                           |
| timer button (`controls.tsx`)                | `every 1s`                         | `m:ss` since `data-started`                                                |
| `SelectStr` with `launch` (`inputs.tsx`)     | `change`                           | `launchFromOptions()`: the "New" item opens the add dialog                 |
| `RCard` (`cards.tsx`)                        | `click`                            | sets `#select1` to the card's tank (again: back to `0`)                    |
| `List` (`cards.tsx`)                         | `click`                            | an `HCard` with `data-modal` opens it in `#modal` (not from a link/button) |
| `Input`, `TextInput` (`inputs.tsx`)          | `keydown[key === 'Enter'] prevent` | Enter does not submit (unless `submit`)                                    |
| `RadioId` (`inputs.tsx`)                     | `change`                           | the caller's `onchange` code                                               |
| photo input (`camera.tsx`)                   | `change prevent`                   | `resizeImage()`, then `resizedone` triggers the upload                     |
| theme radios (`palette.tsx`)                 | `click`                            | `ui('mode', …)` at once; the form posts on `change`                        |
| `#theme-hub` (`palette.tsx`)                 | `setdata from:self`                | `updatePalette()`                                                          |
| blur, alpha sliders (`palette.tsx`)          | `change`                           | `--blurvalue` / `--refraction` on `:root`; blur also toggles `.frosted`    |
| own background radio (`palette.tsx`)         | `htmx:after:request`               | `--bg-url` on `:root` on success                                           |

## `hx-live` expressions

Each one runs after every DOM change or input, so there are only a few, and never one per card or row. They must
not ask the browser for layout (`checkVisibility()`, `offsetHeight`, ...): after a DOM change that forces a style
recalculation of the whole page on every run. `liveCount(sel)` (`cards.tsx`) is `countShown(sel, #select1, #select2)`:
it counts by matching the `data-tag`s with the same rule as `filterCss` (`filterMatch` in `local.js`), not by
visibility.

| Element (file)                       | Expression                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| `LiveFilter` `<style>` (`cards.tsx`) | `hx-live:text` = `filterCss(#select1, #select2)`: the CSS rule that filters cards and rows |
| `RCard` (`cards.tsx`)                | `data-selected` when `#select1` is its tank; scrolls it into view once                     |
| `FillButton` label (`controls.tsx`)  | `hx-live:text` = `liveCount(fillItems)`: the number of fills shown                         |
| `EditButton` icons (`controls.tsx`)  | `hx-live:hidden`: add icon when `#select1` is `0`, edit icon otherwise                     |
| `Slider` output (`inputs.tsx`)       | `hx-live:value` = the slider's value                                                       |

## `hx-trigger` other than the default

| Element (file)                           | Trigger                                                   | Why                                              |
| ---------------------------------------- | --------------------------------------------------------- | ------------------------------------------------ |
| `<body>` (`page.tsx`)                    | `load, resize from:window delay:200ms`                    | device width report                              |
| `#main` (`index.tsx`)                    | `load delay:100ms`                                        | page content after the shell                     |
| goodbye screen (`bye()`, `login.tsx`)    | `load delay:3s`                                           | back to the login page                           |
| search box (`activeSearch.tsx`)          | `input changed delay:200ms, keyup[key === 'Enter'], load` | search as you type, also an empty search on open |
| pool radios (`tankPicker.tsx`)           | `change`                                                  | a label click comes before the radio is checked  |
| `#theme-hub` (`palette.tsx`)             | `change`                                                  | any theme radio                                  |
| background form (`palette.tsx`)          | `change, keydown[key === 'Enter'] prevent`                | radio or url field                               |
| `SelectStr` with `launch` (`inputs.tsx`) | `change[target.value !== 'New']`                          | the "New" item is not posted                     |
| photo input (`camera.tsx`)               | `resizedone`                                              | upload after the resize in the browser           |

## Notes

- **Order inside one event.** On a select, the `hx-on:change` handler runs before htmx reads the value for its
  request (seen in the e2e tests, all three browsers). That is why
  `launchFromOptions()` puts the old choice back with `setTimeout`, after the event.
- **`input` before `change`.** On a select, hx-live runs on `input`, before any `change` handler. A value that
  is reset in `change` shows briefly to the hx-live expressions.
- **ids.** Ids used across files are in `src/dom.ts` (`ID.x` on the element, `sel(ID.x)` in a reference). Ids
  inside `hx-on` / `hx-live` strings, `local.js` and CSS are checked by `bun run check:dom`.
- **Where code goes.** A one-liner stays in the `hx-on` string; anything longer becomes a `local.js` function that
  gets its selectors as arguments.
