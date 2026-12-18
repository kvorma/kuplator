import type { RegistryView } from '@/db/types'
import { Column } from '@/html/page'
import { apiGet } from '@/htmx/ctrl/urls'
import { List, RCard, Row } from '@/htmx/lib/cards'
import type { GetProps } from '@/htmx/types'
import { f, fmtDate } from '@/lib/utils'
import { Welcome } from '@pages/settings/user/help'

export function TankList({ ses }: GetProps) {
  const tanks = ses.user.tankList

  if (tanks.length === 0) return <Welcome />
  return (
    <Column id="1">
      <List>
        {tanks.map((t) => (
          <Tank tank={t} />
        ))}
      </List>
    </Column>
  )
}

function Tank({ tank }: { tank: RegistryView }) {
  return (
    <RCard id={tank.id} post="tanks">
      <Row icon={tank.volume > 12 ? 'doubles' : 'single'}>
        <b>{f(tank.label)} </b>
        <span>
          {tank.volume}L / {tank.pressureRated} bar
        </span>
        {tank.type}
      </Row>
      <Row icon="gasmix" tip="set current gasmix" popup={apiGet('tanks', 'gasmix', tank.id)}>
        <b>{f(tank.gasmix)}</b>
        <span>{f(tank.pressureFilled)} bar</span>({fmtDate(tank.measuredAt)})
      </Row>
      <Row icon="kompura">
        {tank.fillTime
          ? `<b>${fmtDate(tank.fillTime, 'YYYY-MM-DD')}</b>${tank.fillGas} ${tank.fillPressure} bar`
          : '(no recorded fills)'}
      </Row>
      <Row icon="inspect">
        <b>
          <MarkExpiry due={tank.inspectionDue} />
        </b>
      </Row>
      <Row multi icon="editnotes" tip="edit tank notes" popup={apiGet('tanks', 'meta', tank.id)}>
        {f(tank.meta, '(no notes)')}
      </Row>
      {tank.fillNote && (
        <Row multi icon="notes">
          {f(tank.fillNote, '(no fill notes)')}
        </Row>
      )}
    </RCard>
  )
}

function MarkExpiry({ due }: { due: Date | null }) {
  const date = fmtDate(due, 'YYYY-MM')
  return due && due.getTime() > Date.now() ? <>{date}</> : <mark>{date}</mark>
}
