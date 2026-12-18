import { ID, sel } from '@/dom'
import { Main } from '@/html/page'
import { MutateHeader } from '@/htmx/lib/partial'
import type { GetProps, HxResult, PostProps, SelectItem } from '@/htmx/types'
import type { Session } from '@/srvs/session'
import { e } from '@/lib/utils'
import { views } from '@/main'
import { EveryItem } from '@/htmx/config'
import { SelectId } from '@/htmx/lib/inputs'
import { apiPost } from '@/htmx/ctrl/urls'
import { compressorLogPage } from './compressorLog'
import { inspectionsPage } from './inspections'
import { fillStatsPage } from './fillStats'
import { filterExpiredPage } from './filterExpired'

// The statistics of the select menu. The item id is 1001 + index (the value of the select, sent with both selects'
// posts), so add new ones at the end.
//   staff      shown to staff and admins only (the menu leaves it out, ops.tsx refuses it)
//   inBrowser  filters its own rows by the compressor select (LiveFilter): a compressor change fetches nothing

interface Stat {
  name: string
  short: string // the name on a phone
  page: (props: PostProps) => HxResult | Promise<HxResult>
  staff?: true
  inBrowser?: true
}

const stats: Stat[] = [
  { name: 'Compressor Log', short: 'Log book', page: compressorLogPage, inBrowser: true },
  { name: 'Inspections expiry', short: 'Inspections', page: inspectionsPage },
  { name: 'Fills this year', short: 'This year', page: (props) => fillStatsPage({ ...props, ep: 'this' }) },
  { name: 'Fills last year', short: 'Last year', page: (props) => fillStatsPage({ ...props, ep: 'last' }) },
  { name: 'Expired filter fills', short: 'Expired filter', page: filterExpiredPage, staff: true },
]
const FIRST = 1001

// the statistic with this id: undefined for an unknown id, 'auth' if the user may not see it
export function getStat(ses: Session, id: number): Stat | 'auth' | undefined {
  const stat = stats[id - FIRST]
  if (!stat) return undefined
  return stat.staff && !ses.user.isStaff ? 'auth' : stat
}

export async function statsPage(props: GetProps): Promise<HxResult> {
  const { ses } = props
  const names = [EveryItem, ...views.compressorNames]
  const plist: SelectItem[] = stats
    .map((s, i) => ({ id: FIRST + i, name: ses.isMobile ? s.short : s.name, s }))
    .filter(({ s }) => !s.staff || ses.user.isStaff)
    .map(({ id, name }) => ({ id, name }))

  // the page always opens with the first statistic
  const table = compressorLogPage(props)

  return {
    ok: true,
    main: <Main>{table.main}</Main>,
    partial: (
      <MutateHeader
        ses={ses}
        L1={undefined}
        L2={<SelectId label="Statistics" list={plist} selected={plist[0]!.id} post="stats" include={sel(ID.select2)} />}
        L3={<CompressorSelect label="Compressor" list={names} selected={ses.eph.selectedCompId} />}
        R2={null}
      />
    ),
  }
}

interface SelectProps {
  label: JSX.Element
  list: SelectItem[]
  selected: number
}

export function CompressorSelect({ label, list, selected }: SelectProps) {
  return (
    <span class="vertical left-align myselect">
      {/* <div class="field label suffix border transparent small small-round small-elevate"> */}
      <label for={ID.select2}>{label}</label>
      <select
        // #select2: the compressor log filters its rows by it (LiveFilter); the other statistics are fetched again
        id={ID.select2}
        name="compressor"
        hx-post={apiPost('stats', 'compressor')}
        // the statistic shown (#select1) goes along: the post answers with its table
        hx-include={sel(ID.select1)}
        // same target as the statistic select (SelectId): both answer with the table in <Column id="1">
        hx-target={sel(ID.column1)}
        hx-swap="outerHTML"
      >
        {list.map((i) => (
          <option value={String(i.id)} selected={selected === i.id}>
            {e`${i.name}`}
          </option>
        ))}
      </select>
      {/* <i>arrow_drop_down</i>
      </div> */}
    </span>
  )
}
