import { ID, sel } from '@/dom'
import type { FillsView } from '@/db/types'
import { Column } from '@/html/page'
import { apiGet } from '@/htmx/ctrl/urls'
import { LiveFilter } from '@/htmx/lib/cards'
import type { GetProps } from '@/htmx/types'
import { e, fmtDate, tankName } from '@/lib/utils'
import { fillEditable } from './cards'

export function FillsTable({ ses }: GetProps) {
  const path = apiGet('fills', 'edit') + '&id='
  const fills = ses.user.fillsList
  return (
    <Column id="2" pad="small">
      <LiveFilter v1={ses.eph.selectedTankId} />
      <table
        // hrows: the css counts the rows that are shown into the footer (.hrow-total, app.css)
        class="hrows border background small-space no-margin small-round glass"
        // listen clicks from table and open modal if a cell with data-id is clicked (td)
        hx-on={`
click -> let id = event.target.dataset.id; 
         if (id) { 
           openDialog('${sel(ID.modal)}', '${path}'+id, '${sel(ID.modalForm)}');
         }`}
      >
        <thead class="fixed glass">
          <tr>
            <th>date</th>
            <th>tank</th>
            <th>bar</th>
            <th>gas</th>
            <th>compressor</th>
            <th>hours</th>
          </tr>
        </thead>
        <tbody>
          {fills.map((t) => (
            <FillRow fill={t} isMobile={ses.isMobile} />
          ))}
        </tbody>
        <tfoot class="fixed">
          <tr>
            <th class="no-wrap hrow-total" id={ID.tableTotal}></th>
            <th></th>
            <th></th>
            <th></th>
            <th></th>
            <th></th>
          </tr>
        </tfoot>
      </table>
    </Column>
  )
}

export function FillRow({ fill, isMobile }: { fill: FillsView; isMobile: boolean }) {
  const editable = fillEditable(fill)
  return (
    <tr class="hrow" data-tag1={fill.tankId}>
      {/* not editable: see Fill in cards.tsx */}
      <td data-id={editable ? fill.id : undefined} class={editable ? 'link' : undefined}>
        {fmtDate(fill.startedAt, isMobile ? 'yy-MM-DD' : 'YYYY-MM-DD hh:mm')}
      </td>
      <td>{tankName(fill.tank, fill.tankDeleted)}</td>
      <td>{fill.pressure}</td>
      <td>{fill.gas}</td>
      <td>{e`${fill.compressor}`}</td>
      <td>{fill.compressorHours}</td>
    </tr>
  )
}
