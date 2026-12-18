import { hxErr, hxOk } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import { toInt } from '@/db/validation'
import type { PageOps } from '@/htmx/ctrl/ops'
import { getStat, statsPage } from './index'

// All operations of the statistics page: op name -> function

export const statsOps = {
  get: {
    tab: statsPage, //              whole page (tab switch), opens with the compressor log
    refresh: statsPage,
  },
  post: {
    select1: selectStat, //         statistic picked from the select menu: returns its table
    compressor: selectCompressor, // compressor picked from the select menu
  },
} satisfies PageOps

// Both selects send both values: the statistic (select1) and the compressor (compressor), so the answer is the one
// this tab shows (two tabs of one login share the session). The compressor is also kept as the session's default
// (ses.eph.selectedCompId): the statistics read it there, and it carries over to the other pages and the fill form.

// statistic picked from the select menu

export function selectStat(props: PostProps) {
  return showStat(props, false)
}

// compressor picked from the select menu. The compressor log has rows of all compressors
// and is filtered in the browser, the other statistics are fetched again.

export function selectCompressor(props: PostProps) {
  return showStat(props, true)
}

function showStat(props: PostProps, compressorChanged: boolean) {
  const { form, ses } = props
  ses.eph.selectedCompId = toInt(form.get('compressor')) ?? ses.eph.selectedCompId
  const stat = getStat(ses, toInt(form.get('select1')) ?? 1001)
  if (!stat) return hxErr('id')
  if (stat === 'auth') return hxErr('auth')
  if (compressorChanged && stat.inBrowser) return hxOk()
  return stat.page(props)
}
