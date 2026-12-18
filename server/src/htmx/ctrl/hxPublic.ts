import { hxLogin } from '@/htmx/public/login'
import { hdr, hxErr, hxFatal, hxOk } from '@/htmx/lib/result'
import { errorPageResponse, readForm, toResponse } from '@/htmx/lib/response'
import type { PubProps } from '@/htmx/types'
import { db, logger } from '@/main'
import { isString } from 'remeda'
import { resetPasswdHandler, resetPasswdPage } from '@/htmx/public/resetPasswd'
import { confirmSignup, signup } from '@/htmx/public/signup'
import type { validations } from '@/db/schemas/schema'
import { getError } from '@/lib/error'

export const pubPages = {
  login: ['demo'],
  reset: ['request', 'reset'],
  signup: ['signup'],
  about: [],
} as const

type PubPages = { [K in keyof typeof pubPages]: (typeof pubPages)[K][number] }
export type PubEP = keyof typeof pubPages
export type PubOpName<EP extends PubEP & string> = PubPages[EP]

export function pubPost<EP extends PubEP, OP extends PubOpName<EP>>(ep: EP, op: OP, id = '') {
  return `/htmx/pub/${ep}?op=${op}&id=${id}`
}

// public page address without an op (the login form posts here, bye() loads the login page from here)
export const pubUrl = (ep: PubEP) => `/htmx/pub/${ep}`

export const isPubEpName = (key: unknown): key is PubEP => isString(key) && pubPages[key as PubEP] !== undefined

export async function hxPubGet({ req, ep }: PubProps): Promise<Response> {
  const params = new URL(req.url).searchParams
  logger.debug('hxPubGet: Path =', ep, ' ,params =', Array.from(params.entries()))

  switch (ep) {
    case 'login':
      return toResponse(hxOk('', hdr.redirect('/login')))
    default:
      return toResponse(hxFatal('path'))
  }
}

// Central catch, as in hxGet.ts / hxPost.ts: a handler that throws answers with an error snackbar

export async function hxPubPost(props: PubProps): Promise<Response> {
  try {
    return await runPubPost(props)
  } catch (err) {
    logger.error(`public POST ${props.ep}${new URL(props.req.url).search} failed:`, err)
    return toResponse(hxErr('int'))
  }
}

async function runPubPost({ req, ep }: PubProps): Promise<Response> {
  const params = new URL(req.url).searchParams
  const form = await readForm(req)
  if (!form) return toResponse(hxErr('form'))

  logger.debug('hxPubPost: Path =', ep, ' ,params =', Object.fromEntries(params.entries()))
  logger.debug('hxPubPost: formData =', Object.fromEntries(form.entries()))

  switch (ep) {
    case 'login':
      return toResponse(await hxLogin({ req, ep, params, form }))
    case 'reset':
      return toResponse(await resetPasswdHandler({ req, ep, params, form }))
    case 'signup':
      return toResponse(await signup({ req, ep, params, form }))

    default:
      return errorPageResponse(404)
  }
}

type Validations = typeof validations.$inferSelect

export async function deepLink({ req, ep }: PubProps): Promise<Response> {
  const params = new URL(req.url).searchParams
  const op = params.get('op')
  logger.debug('deeplink:', ep, op)

  let val: Validations | undefined
  try {
    val = await db.query.validations.findFirst({ where: { secret: ep } })
  } catch (err) {
    getError(err)
  }
  if (!val) return errorPageResponse(404)
  if (val.expiresAt.getTime() < Date.now()) return errorPageResponse(410)

  if (op === 'reset') return resetPasswdPage(ep, val)
  if (op === 'confirm') return confirmSignup(ep, val)
  return errorPageResponse(404)
}
