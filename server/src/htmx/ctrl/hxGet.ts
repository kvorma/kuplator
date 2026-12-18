import { round } from 'remeda'
import { addAppBar } from '@/html/appbar'
import { hdr, hxErr, hxFatal } from '@/htmx/lib/result'
import { toResponse } from '@/htmx/lib/response'
import { isStalePage, logger, motds } from '@/main'
import type { Session } from '@/srvs/session'
import { isAuthEpName } from './urls'
import { runGet } from './ops'
import { pageOps } from './pages'

// Central catch: a handler that throws answers with an error snackbar instead of a plain 500.
// The error is logged here with its stack, the user only sees the generic message.

export async function hxAuthGet(req: Bun.BunRequest, path: string, ses: Session): Promise<Response> {
  try {
    return await authGet(req, path, ses)
  } catch (err) {
    logger.error(`GET ${path}${new URL(req.url).search} failed:`, err)
    return toResponse(hxErr('int'))
  }
}

async function authGet(req: Bun.BunRequest, path: string, ses: Session): Promise<Response> {
  const startNS = Bun.nanoseconds()
  const params = new URL(req.url).searchParams
  logger.debug('hxGet: Path =', path, ' ,params =', Object.fromEntries(params.entries()))

  if (!isAuthEpName(path)) return toResponse(hxErr('path'))
  if (path === 'admin' && !ses.user.isAdmin) return toResponse(hxFatal('auth'))
  if (path === 'staff' && !ses.user.isStaff) return toResponse(hxFatal('auth'))

  // collect some useful parameters
  const op = params.get('op')
  // const source = req.headers.get('HX-Source') ?? ''  // no longer used

  // redirect from fill to tanks - happens when width grows due to window resize or rotation to lanscape
  const ep = path === 'fills' && (op === 'tab' || op === 'refresh') && !ses.isMobile ? 'tanks' : path

  // The page was rendered by an earlier server process (restart): reload it to get the current state.
  // if op is tab (page) switch, redirect to the new page which also get the current state.
  if (isStalePage(req)) {
    logger.debug(`GET ${path}?op=${op}: stale run id - reload`)
    return toResponse({ ok: true, headers: op === 'tab' ? [hdr.redirect(ep)] : [hdr.reload] })
  }

  // run the operation from the page's op table

  const result = await runGet(pageOps[ep], { ep, ses, params })
  // handler errors (bad op, missing id, ..) are reported in the snackbar. They do not end the session
  if (!result.ok) return toResponse(result)

  // page switch: refresh the app bar too
  const appbar = op === 'tab' ? addAppBar({ ses, tabs: ses.pages, page: ep }) : ''
  const partial = ((result.partial as string) ?? '') + appbar

  // adjust browser url if redirect/refresh
  const headers = [...(result.headers ?? [])]
  if (op === 'refresh' || ep !== path) headers.push(hdr.replace(ep))

  // Message of the day (srvs/motd.ts), only with the page content, as its own `motd` event so it does not collide
  // with a `note` of the answer. A message is sent once per session; it is stored as seen only when the user taps
  // it away, so a message hidden by the timer shows again in the next session. The demo user: once per session.
  if (op === 'tab') {
    const msgs = await motds.get(ses)
    if (msgs.length) headers.push(hdr.motd(msgs))
  }
  const res = toResponse({ ...result, partial, headers })
  const kB = (result.main ? (result.main as string).length : 0) + partial.length // missing headers[][]
  const runMS = (Bun.nanoseconds() - startNS) / 1000000
  logger.debug(`GET ${path}?op=${op} took ${round(runMS, 3)} ms, ${Math.round(kB / 1024)} kB`)
  return res
}
