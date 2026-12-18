import { isNumber, isString } from 'remeda'
import type { IconName } from '@/htmx/lib/svgicons'
import type { PostHandler } from './ops'
import type { Pages } from './pages'

// Pages: tab name, icon and path. `url` tells if the page has an address of its own (/tanks)

export type AppPageItem =
  | { name: string; icon: string; type: 'font'; path: string; url: boolean }
  | { name: string; icon: IconName; type: 'svg'; path: string; url: boolean }
type AppPage = {
  [key in 'stats' | 'comps' | 'fills' | 'logs' | 'tanks' | 'user' | 'admin' | 'staff']: AppPageItem
}

export const appPages: AppPage = {
  stats: { name: 'Statistics', icon: 'stats', type: 'svg', path: 'stats', url: true },
  comps: { name: 'Compressors', icon: 'kompura', type: 'svg', path: 'comps', url: true },
  fills: { name: 'Fills', icon: 'doubles', type: 'svg', path: 'fills', url: true },
  logs: { name: "Ship's Log", icon: 'icc', type: 'svg', path: 'logs', url: true },
  tanks: { name: 'Registry', icon: 'registry', type: 'svg', path: 'tanks', url: true },
  user: { name: 'Settings', icon: 'settings', type: 'svg', path: 'user', url: false },
  staff: { name: 'staff', icon: 'dg', type: 'svg', path: 'staff', url: false },
  admin: { name: 'admin', icon: 'urmas', type: 'svg', path: 'admin', url: false },
} as const

export type GetEpName = keyof typeof appPages

export const isAuthEpName = (ep: unknown): ep is GetEpName => isString(ep) && Object.hasOwn(appPages, ep)

// Typed URLs. The allowed endpoint / op / act names come from the op tables (ctrl/pages.ts):
//
//   apiGet('tanks', 'edit', 1005)             /htmx/auth/tanks?op=edit&id=1005
//   apiPost('tanks', 'delete', 1005)          /htmx/auth/tanks?op=delete&id=1005
//   apiPost('user', 'account', 'passwd')      /htmx/auth/user?op=account&act=passwd

type Ep = keyof Pages

// logout is the only POST without an op table (hxPost.ts)
export const logoutUrl = '/htmx/auth/logout'
type GetOp<EP extends Ep> = keyof Pages[EP]['get']
type PostOp<EP extends Ep> = keyof Pages[EP]['post']

// sub-actions of an op, or never if the op is a plain handler
type PostAct<EP extends Ep, OP extends PostOp<EP>> = Pages[EP]['post'][OP] extends PostHandler
  ? never
  : keyof Pages[EP]['post'][OP] & string

export function apiGet<EP extends Ep, OP extends GetOp<EP>>(ep: EP, op: OP, id?: number) {
  return `/htmx/auth/${ep}?op=${String(op)}${isNumber(id) ? '&id=' + id.toString() : ''}`
}

export function apiPost<EP extends Ep, OP extends PostOp<EP>, ACT extends PostAct<EP, OP>>(
  ep: EP,
  op: OP,
  act?: ACT | number,
  id?: number | string
) {
  let res = `/htmx/auth/${ep}?op=${String(op)}`
  if (isString(act)) res += `&act=${act}`
  if (isNumber(act)) res += '&id=' + act.toString()
  if (isString(id)) res += '&id=' + id
  if (isNumber(id)) res += '&id=' + id.toString()
  return res
}

// every page with an address has op=tab: the whole page, used for tab switch and first load

export const tabUrl = (ep: GetEpName) => `/htmx/auth/${ep}?op=tab`
