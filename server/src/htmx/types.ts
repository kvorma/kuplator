// htmx core (ajax) types and related constants/asserts/guards

import type { Session } from '@/srvs/session'
import { bp } from './config'
import { isString } from 'remeda'
import type { DeviceClass } from '@/db/types'

// device type to allow different presentation for mobile and others

export const toDeviceClass = (width: number): DeviceClass =>
  width < bp.tablet ? 'mobile' : width < bp.large ? 'tablet' : 'large'

// form data as Bun's request gives it (not quite the DOM FormData type)
export type BunFormData = Awaited<ReturnType<Bun.BunRequest['formData']>>

export interface GetProps {
  ep: string
  ses: Session
  params: URLSearchParams
}

export interface PostProps extends GetProps {
  req: Bun.BunRequest
  form: BunFormData
}

export interface PubProps {
  req: Bun.BunRequest
  ep: string
}

export interface PubHandlerProps extends PubProps {
  params: URLSearchParams
  form: BunFormData
}

// error shown on snackbar to user. Keep short.

export const HxErrors = {
  auth: 'permission denied',
  db: 'database operation failed',
  demo: 'Demo account: changes are not saved',
  disabled: 'account disabled',
  expired: 'link expired',
  form: 'Bad or missing value in form',
  full: 'Limit reached',
  id: 'Item id missing or wrong',
  int: 'unclassified internal error',
  io: 'filesystem operation failed',
  login: 'Wrong email or password',
  missing: 'value not found',
  net: 'Network operation failed',
  passwd: 'Wrong password',
  path: 'Unknown API path',
  reload: 'Server restarted - reloading the page',
  reserved: 'already in use',
  secret: 'bad secret given',
  type: 'Bad data type',
  unknown: 'Unknown operation requested',
}
export type HxErrorCode = keyof typeof HxErrors
export const isHxECode = (code: unknown): code is HxErrorCode =>
  isString(code) && HxErrors[code as HxErrorCode] !== undefined

// What every htmx handler returns. ctrl/hxGet.ts, hxPost.ts and hxPublic.ts turn it into a
// Response with toResponse() (htmx/lib/response.tsx). Build one with the hx*() helpers of htmx/lib/result.ts.
//
//   main      html for the request's target
//   partial   <hx-partial> elements for other parts of the page
//   msg       snackbar message
//   headers   extra response headers from the hx.* helpers
//   status    HTTP status, default 200 with html and 204 without

export type HxOkResult = {
  ok: true
  main?: JSX.Element
  partial?: JSX.Element
  msg?: string
  headers?: string[][]
  status?: number
}
// fatal: the error snackbar ends the session (hxFatal)
export type HxErrResult = {
  ok: false
  code: HxErrorCode
  status: number
  msg: string
  headers?: string[][]
  fatal?: true
}
export type HxResult = HxOkResult | HxErrResult

export interface SelectItem {
  name: string
  id: number
  meta?: string | number
}

// the endpoint of an account form: the user's own settings or the admin dialog (pages/settings/accountFields.tsx)
export type AccountEp = 'user' | 'admin'
// a password field for the new or the current password (htmx/lib/inputs.tsx)
export type PasswordMode = 'new' | 'current'

export type BeerSizes = 'no' | 'tiny' | 'small' | 'medium' | 'large'
