import type { CompressorsView } from '@/db/types'
import { Column } from '@/html/page'
import { apiGet } from '@/htmx/ctrl/urls'
import { RCard, List, Row } from '@/htmx/lib/cards'
import type { GetProps } from '@/htmx/types'
import { e, f, fmtDate } from '@/lib/utils'
import { views } from '@/main'
import type { Session } from '@/srvs/session'

export function Compressors({ ses }: GetProps) {
  const compressors = views.compressors.list
  return (
    <Column id="1">
      <List>
        {compressors.map((c) => (
          <CompressorCard comp={c} ses={ses} />
        ))}
      </List>
    </Column>
  )
}

export function CompressorCard({ comp, ses, hide }: { comp: CompressorsView; ses: Session; hide?: boolean }) {
  const pop = ses.user.isStaff ? apiGet('comps', 'meta', comp.id) : undefined
  return (
    <RCard id={comp.id} post="comps" visible={hide}>
      <Row icon="kompura">
        <b>{f(comp.label)}</b>
        {e`${comp.model}`}
      </Row>
      <Row icon="counter" tip="compressor hours" popup={apiGet('comps', 'hours', comp.id)}>
        <b>{comp.hours}h</b>
        {comp.changed && <FilterTime comp={comp} />}
      </Row>
      <Row multi icon="notes" tip="edit notes" popup={pop}>
        {f(comp.meta, '(no notes)')}
      </Row>
    </RCard>
  )
}

function FilterTime({ comp }: { comp: CompressorsView }) {
  const { hours, changed, interval, changedAt } = comp
  const overtime = changed && interval ? hours > changed + interval : false

  return (
    <>
      filter {overtime ? <mark>{changed}h</mark> : <b>{changed}h</b>}({fmtDate(changedAt, 'YYYY-MM-DD')})
    </>
  )
}
