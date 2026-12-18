import type { FillsView } from '@/db/types'
import { Column } from '@/html/page'
import { apiGet } from '@/htmx/ctrl/urls'
import { HCard, List, LiveFilter, NoCard, Row } from '@/htmx/lib/cards'
import { SvgButton } from '@/htmx/lib/svgicons'
import type { GetProps } from '@/htmx/types'
import { views } from '@/main'
import { REMOVED } from '@/db/ids'
import { e, f, fmtDate, tankName } from '@/lib/utils'

export function FillsCards({ ses }: GetProps) {
  const fills = ses.user.fillsList
  return (
    <Column id="2">
      <LiveFilter v1={ses.eph.selectedTankId} />
      <List count>
        <NoCard>
          <SvgButton icon="doubles" off tip="end" class="large right-margin" />
          No fills
        </NoCard>
        {fills.map((t) => (
          <Fill fill={t} vol={views.registry.byId(t.tankId)?.volume} />
        ))}
      </List>
    </Column>
  )
}

// The fill form takes any tank (own, club, another member's, the guest tank), but not the "(removed)"
// placeholder or a deleted tank, which saveFill rejects. The table uses the same rule.
export const fillEditable = (fill: FillsView) => fill.tankId !== REMOVED && !fill.tankDeleted

export function Fill({ fill, vol }: { fill: FillsView; vol?: number }) {
  const modal = fillEditable(fill) ? apiGet('fills', 'edit', fill.id) : undefined
  return (
    <HCard tag1={fill.tankId} modal={modal}>
      <Row icon="calendar">
        <b>{fmtDate(fill.startedAt)}</b>
      </Row>
      <Row icon={vol && vol > 12 ? 'doubles' : 'single'}>
        <b>{tankName(fill.tank, fill.tankDeleted)}</b>
        {fill.pressure} bar, {fill.gas}
      </Row>
      <Row icon="kompura">
        <b>{e`${fill.compressor}`}</b>
        {f(fill.compressorHours)}h
      </Row>
      <Row icon="gasmix">
        <b>{f(fill.gasmix)}</b>
      </Row>
      <Row multi icon="notes">
        {f(fill.notes)}
      </Row>
    </HCard>
  )
}
