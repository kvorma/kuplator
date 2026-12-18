// All op tables, keyed by endpoint: /htmx/auth/<endpoint>
//
// Only the dispatchers (hxGet.ts, hxPost.ts) may import this file at runtime. Components get
// their URLs from apiGet() / apiPost() in ctrl/urls.ts, which uses the type only.

import { adminOps } from '@pages/settings/admin/ops'
import { compsOps } from '@pages/comps/ops'
import { fillsOps } from '@pages/fills/ops'
import { logsOps } from '@pages/logs/ops'
import { statsOps } from '@pages/stats/ops'
import { tanksOps } from '@pages/tanks/ops'
import { userOps } from '@pages/settings/user/ops'
import { browserOps } from './browser'
import type { PageOps } from './ops'
import { staffOps } from '@pages/settings/staff/ops'

export const pageOps = {
  stats: statsOps,
  comps: compsOps,
  fills: fillsOps,
  logs: logsOps,
  tanks: tanksOps,
  user: userOps,
  admin: adminOps,
  staff: staffOps,
  browser: browserOps, // window resize and color scheme reports from the browser
} satisfies Record<string, PageOps>

export type Pages = typeof pageOps
