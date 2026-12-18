import { ID } from '@/dom'
import { LiveFilter } from '@/htmx/lib/cards'
import type { FillslogView, MaintenanceView } from '@/db/types'
import { Column, TableBox } from '@/html/page'
import { hxOk } from '@/htmx/lib/result'
import type { GetProps } from '@/htmx/types'
import { e, fmtDate, tankName } from '@/lib/utils'
import { logger, views } from '@/main'
import type { Session } from '@/srvs/session'
import { ServiceNames } from '@/htmx/config'

export function compressorLogPage({ ses }: GetProps) {
  const fills = ses.user.recent(views.fillslog.list, (f) => f.time)
  const selected = ses.eph.selectedCompId
  // rows of all compressors: LiveFilter hides the others when the compressor select (#select2) changes
  const services = [...ses.user.recent(views.maintenance.list, (m) => m.time)]

  logger.debug('loaded fills and services:', fills.length, services.length)

  const html = (<TableView fills={fills} services={services} ses={ses} selected={selected} />) as string

  return hxOk(html)
}

// services is a working copy (newest first): each CompLogRow takes the services done after its fill.
// The rows (.hrow) carry the compressor id in data-tag2; "Total: n" is a css counter of the rows shown (hrows, app.css).
interface TableProps {
  fills: readonly FillslogView[]
  services: MaintenanceView[]
  ses: Session
  selected: number // compressor id, 0 = all
}

function TableView({ fills, services, ses, selected }: TableProps) {
  return (
    <Column id="1" pad="small">
      <LiveFilter v2={selected} />
      <TableBox>
        <table class={`stats hrows min border small-space`}>
          <thead class="stats fixed glass">
            <tr>
              <th>date</th>
              <th>user</th>
              <th>tank</th>
              <th>bar</th>
              <th>gas</th>
              <th>compressor</th>
              <th>hours</th>
            </tr>
          </thead>
          <tbody class="stats">
            {fills.map((t) => (
              <CompLogRow fill={t} services={services} ses={ses} />
            ))}
          </tbody>
          <tfoot class="fixed stats glass">
            <tr>
              <th class="no-wrap hrow-total" id={ID.tableTotal}></th>
              <th></th>
              <th></th>
              <th></th>
              <th></th>
              <th></th>
              <th></th>
            </tr>
          </tfoot>
        </table>
      </TableBox>
      <div class="max"></div>
    </Column>
  )
}

interface RowProps {
  fill: FillslogView
  services: MaintenanceView[]
  ses: Session
}

export function CompLogRow({ fill, services, ses }: RowProps) {
  let row1 = ''

  // all services newer than this fill go above it (there can be several between two fills)
  while (services[0] && services[0].time.getTime() >= fill.time.getTime()) {
    const srv = services.shift() as MaintenanceView
    const srvName = ServiceNames[srv.type] ?? 'unknown service'
    const compName = views.compressors.byId(srv.compressorId)?.label ?? 'unknown'
    row1 += (
      <tr class="hrow min" data-tag2={srv.compressorId}>
        <td>
          <b>{fmtDate(srv.time, ses.isMobile ? 'yy-MM-DD' : 'YYYY-MM-DD hh:mm')}</b>
        </td>
        <td>
          <b>{e`${srv.kuplero}`}</b>
        </td>
        <td>
          <b>{srvName}</b>
        </td>
        <td></td>
        <td></td>
        <td>
          <b>{e`${compName}`}</b>
        </td>
        <td>
          <b>{srv.hours}</b>
        </td>
      </tr>
    ) as string
  }
  const row2 = (
    <tr class="hrow min" data-tag2={fill.compId}>
      <td>{fmtDate(fill.time, ses.isMobile ? 'yy-MM-DD' : 'YYYY-MM-DD hh:mm')}</td>
      <td>{e`${fill.userName}`}</td>
      <td>{tankName(fill.tankName, fill.tankDeleted)}</td>
      <td>{fill.pressure}</td>
      <td>{fill.gas}</td>
      <td>{e`${fill.compName}`}</td>
      <td>{fill.compHours}</td>
    </tr>
  ) as string
  return row1 + row2
}
