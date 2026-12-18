import type { MaintenanceView } from '@/db/types'
import { Column } from '@/html/page'
import { HCard, List, LiveFilter, Row } from '@/htmx/lib/cards'
import type { GetProps } from '@/htmx/types'
import { e, f, fmtDate } from '@/lib/utils'
import { auth, views } from '@/main'
import { isNonNullish } from 'remeda'
import { CompressorCard } from './cards'
import { apiGet } from '@/htmx/ctrl/urls'

const desc = {
  filter: 'Filter change',
  oil: 'Oil change',
  service: 'Scheduled service',
  repair: 'Repair',
}

export function Services({ ses }: GetProps) {
  const maintenance = ses.user.recent(views.maintenance.list, (m) => m.time)
  const comps = views.compressors.list

  return (
    <Column id="2">
      <LiveFilter v1={ses.eph.selectedCompId} v2="All" />
      <List>
        {ses.isMobile ? comps.map((c) => <CompressorCard comp={c} hide={true} ses={ses} />) : ''}
        {maintenance.map((m) => (
          <ServiceCard work={m} canEdit={auth.hasPermission(ses.user, m.kupleroId, 'staff')} />
        ))}
      </List>
    </Column>
  )
}

function ServiceCard({ work, canEdit }: { work: MaintenanceView; canEdit: boolean }) {
  const modal = canEdit ? apiGet('comps', 'work', work.id) : undefined
  return (
    <HCard tag1={work.compressorId} tag2={work.type} modal={modal}>
      <Row icon="work">
        <b>{f(desc[work.type])}: </b>
        {e`${work.label} - ${work.model}`}
      </Row>
      <Row icon="urmas">
        <b>{fmtDate(work.time, 'YYYY-MM-DD')}</b> by {e`${work.kuplero}`}
      </Row>
      <Row icon="counter">
        <b>{work.hours}h</b>
        {isNonNullish(work.interval) && <span> next service: {work.hours + work.interval}h</span>}
      </Row>
      <Row multi icon="notes">
        {f(work.notes, '(no notes)')}
      </Row>
    </HCard>
  )
}
