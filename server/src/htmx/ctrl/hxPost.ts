import { hxErr, hxFatal } from '@/htmx/lib/result'
import { readForm, toResponse } from '@/htmx/lib/response'
import { hxLogout } from '@/htmx/public/login'
import { isStalePage, logger } from '@/main'
import type { Session } from '@/srvs/session'
import { round } from 'remeda'
import { runPost, type PageOps } from './ops'
import { pageOps, type Pages } from './pages'

// The read-only demo user (role demo) may send only the POSTs that change the session's UI state: the selects
// in the header, the tank picker and the browser reports. Everything else would change shared data.
// Logout is always allowed. So are the palette settings: they are not stored, all demo sessions share them
// (a change shows to the other visitors too) and they go back to the defaults every hour (User.hourly).

const viewPosts: { [EP in keyof Pages]?: readonly (keyof Pages[EP]['post'])[] } = {
  browser: ['resize', 'theme', 'motd'],
  tanks: ['select1'],
  comps: ['select1'],
  logs: ['select1', 'select2'],
  stats: ['select1', 'compressor'],
  fills: ['search', 'pool', 'tank'],
  user: ['palette'],
}

const isViewPost = (ep: keyof Pages, op: string | null): boolean =>
  op !== null && ((viewPosts[ep] as readonly string[] | undefined)?.includes(op) ?? false)

// Central catch: a handler that throws answers with an error snackbar instead of a plain 500.
// The error is logged here with its stack, the user only sees the generic message.

export async function hxAuthPost(req: Bun.BunRequest, ep: string, ses: Session): Promise<Response> {
  try {
    return await authPost(req, ep, ses)
  } catch (err) {
    logger.error(`POST ${ep}${new URL(req.url).search} failed:`, err)
    return toResponse(hxErr('int'))
  }
}

async function authPost(req: Bun.BunRequest, ep: string, ses: Session): Promise<Response> {
  const startNS = Bun.nanoseconds()

  const params = new URL(req.url).searchParams
  const source = req.headers.get('HX-Source') ?? '' // no longer used but useful in debugging

  // The page was rendered by an earlier server process (restart): the form is not applied, because the
  // per-session UI state (ses.eph) it may depend on is gone. The snackbar reloads the page. Logout still works.
  if (ep !== 'logout' && isStalePage(req)) {
    logger.debug(`POST ${ep}?op=${params.get('op') ?? ''}: stale run id - reload`)
    return toResponse(hxErr('reload'))
  }

  const form = await readForm(req)
  if (!form) return toResponse(hxErr('form'))

  logger.debug('hxPost: Ep =', ep, ',source =', source, ',params =', Object.fromEntries(params.entries()))
  logger.trace('hxPost: formData =', Object.fromEntries(form.entries()))

  const props = { req, ep, ses, params, form }

  // logout is the only POST without an op table

  if (ep === 'logout') return toResponse(await hxLogout(props))

  if (!Object.hasOwn(pageOps, ep)) return toResponse(hxFatal('path'))
  if (ep === 'admin' && !ses.user.isAdmin) return toResponse(hxFatal('auth'))
  if (ep === 'staff' && !ses.user.isStaff) return toResponse(hxFatal('auth'))
  if (ses.user.isDemo && !isViewPost(ep as keyof Pages, params.get('op'))) return toResponse(hxErr('demo'))

  const ops: PageOps = pageOps[ep as keyof typeof pageOps]
  const res = toResponse(await runPost(ops, props))

  const runMS = (Bun.nanoseconds() - startNS) / 1000000
  logger.debug(`POST operation took ${round(runMS, 3)} ms`)

  return res
}
