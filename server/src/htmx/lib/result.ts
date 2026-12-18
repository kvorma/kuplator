// Handler results: every op returns one of these (an HxResult), and the dispatcher turns it into a Response
// with toResponse() (htmx/lib/response.tsx). Names: hx*() is a result, hdr.* an extra header for one.
// Internal code uses Result with ok() / error() (lib/error.ts) instead.

import { ID, sel, type DomId } from '@/dom'
import type { SnackErrors, SnackMessages } from '@/html/snackbar'
import { HxErrors, type HxErrorCode, type HxErrResult, type HxOkResult, type HxResult } from '@/htmx/types'
import { getError } from '@/lib/error'
import { logger } from '@/lib/logger'
import { isString } from 'remeda'
import { ZodError } from 'zod'

// html for the request's target, plus optional headers: hxOk(<Form />, hdr.retarget(ID.modalForm))
// hxOk() alone means "done, nothing to show" (204)

export const hxOk = (html: JSX.Element = '', ...headers: string[][]): HxOkResult => ({
  ok: true,
  main: html as string,
  headers,
})

// snackbar message, plus optional headers: hxMsg('Updates stored', hdr.retarget(...))

export const hxMsg = (msg: string, ...headers: string[][]): HxOkResult => ({ ok: true, msg, headers })

// done, plus a message, and the element the request came from removes itself: hx-swap="delete" on a list row.
// An empty answer is 200 here, not 204: toResponse() stops the swap of an empty 204 (HX-Reswap: none).

export const hxRemoved = (msg: string): HxOkResult => ({ ok: true, msg, status: 200 })

// HTTP status for an error code

const errStatus: Partial<Record<HxErrorCode, number>> = {
  auth: 403,
  disabled: 403,
  login: 401,
  path: 404,
  reserved: 409,
  expired: 410,
  db: 500,
  int: 500,
  io: 500,
  net: 500,
  reload: 409,
}
const hxErrStatus = (code: HxErrorCode) => errStatus[code] ?? 400

// Error shown in the snackbar, with the code's text and HTTP status. The optional detail is one of:
//   text           what it is about:  hxErr('reserved', 'username') -> 'already in use: username'
//   caught error   logged, its text and status are used:  hxErr('db', err)
// A Zod error (form values that do not fit the table) is always reported as a bad form
// with the field names.

export function hxErr(code: HxErrorCode, detail?: unknown): HxErrResult {
  if (detail instanceof ZodError) {
    const fields = [...new Set(detail.issues.map((i) => i.path.join('.')))].join(', ')
    logger.warn('form validation failed:', detail.issues)
    return { ok: false, code: 'form', status: 400, msg: `${HxErrors.form}: ${fields}` }
  }
  if (detail === undefined) return { ok: false, code, status: hxErrStatus(code), msg: HxErrors[code] }
  if (isString(detail)) return { ok: false, code, status: hxErrStatus(code), msg: `${HxErrors[code]}: ${detail}` }

  const e = getError(detail)
  return { ok: false, code, status: e.code, msg: `${HxErrors[code]}${e.message ? ': ' + e.message : ''}` }
}

// Error that ends the session: the error snackbar logs the user out (sub 'logout', handleSnackbar in local.js).
// For requests that only a tampered or very stale page can make (a page or an op the user has no right to).

export const hxFatal = (code: HxErrorCode): HxErrResult => ({
  ...hxErr(code),
  msg: `${HxErrors[code]} - terminating session`,
  fatal: true,
})

// Error shown on a form field instead of the snackbar, the field named by its name in the form that sent the
// request: the browser marks it invalid (setCustomValidity, the fielderror listener in public/js/local.js).
// The HTTP status comes from the code, as in hxErr. If the page has no such field, local.js shows the error
// in the snackbar instead, so it is never lost.
//   hxFieldErr('email', 'reserved')

export const hxFieldErr = (field: string, code: HxErrorCode): HxErrResult => {
  const status = hxErrStatus(code)
  return { ok: false, code, status, msg: '', headers: [hdr.fieldError(field, HxErrors[code], status)] }
}

// The common ending of a POST that changes data: run the DB writes and the cache reload,
// then answer with a message and a refresh of the page. Any error becomes an error message.
//
//   return hxStore('tanks', 'Record deleted', async () => {
//     await db.update(...)
//     await ses.user.reloadCaches()
//   })

export async function hxStore(page: string, msg: string, write: () => Promise<unknown>): Promise<HxResult> {
  try {
    await write()
    return hxMsg(msg, hdr.location(page))
  } catch (err) {
    return hxErr('db', err)
  }
}

//#### Response headers. Several HX-Trigger headers are merged into one by respond() (response.tsx).

// oxfmt-ignore
export const hdr = {
  // HX-Trigger events, handled in pages/settings/user/palette.tsx (setdata) and html/snackbar.tsx (note)
  data: (tgt: DomId, setdata: object) =>
    ['HX-Trigger', JSON.stringify({ setdata: { target: sel(tgt), setdata } })],
  error: (msg: string, sub: SnackErrors, code: number) =>
    ['HX-Trigger', JSON.stringify({ note: { target: sel(ID.sbError), sub, msg, code } })],
  message: (msg: string, sub: SnackMessages = 'note', code = 204) =>
    ['HX-Trigger', JSON.stringify({ note: { target: sel(ID.sbMessage), sub: sub, msg, code } })],
  // plain texts, one paragraph each (may be in Finnish: respond() escapes the non-ASCII)
  motd: (msgs: string[]) =>
    ['HX-Trigger', JSON.stringify({ motd: { target: sel(ID.sbMotd), msgs } })],
  // no target: htmx dispatches it on the element that sent the request, local.js finds the field in its form
  // (or, without one, sends a note to the error snackbar `sb`)
  fieldError: (field: string, msg: string, code: number) =>
    ['HX-Trigger', JSON.stringify({ fielderror: { field, msg, code, sb: sel(ID.sbError) } })],
  location: (ep: string) =>
    ['HX-Location', `path:/htmx/auth/${ep}?op=refresh target:${sel(ID.main)} swap:outerHTML`],
  redirect: (path: string) =>
    ['HX-Redirect', path.startsWith('/') ? path : `/${path}`],
  replace: (path: string) =>
    ['HX-Replace-Url', path.startsWith('/') ? path : `/${path}`],
  reswap: (swap: string) =>
    ['HX-Reswap', swap],
  retarget: (id: DomId) =>
    ['HX-Retarget', sel(id)],
  noswap: ['HX-Reswap', 'none'],
  reload: ['HX-Refresh', 'true'],
}
