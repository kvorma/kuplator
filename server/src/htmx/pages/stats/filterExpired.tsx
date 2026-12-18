import { ID } from '@/dom'
import { filterExpiredView } from '@/db/schemas/schema'
import type { FilterExpiredView } from '@/db/types'
import { filterExpiredZchema } from '@/db/validation'
import { Column, TableBox } from '@/html/page'
import { hxErr, hxOk } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import { e, fmtDate, tankName } from '@/lib/utils'
import { db, logger } from '@/main'
import * as z from 'zod'
import { eq } from 'drizzle-orm'

// Report: fills of the last 12 months done with an expired filter (filter_expired_view). Each fill is compared
// with the filter change before it, so the list still shows the fills after the filter has been changed.
// Staff only (stats in index.tsx).

export async function filterExpiredPage({ ses }: PostProps) {
  const cid = ses.eph.selectedCompId
  let list: FilterExpiredView[]
  try {
    const query = db.select().from(filterExpiredView)
    list = filterExpiredZchema.parse(await (cid ? query.where(eq(filterExpiredView.compressorId, cid)) : query))
  } catch (err) {
    if (err instanceof z.ZodError) logger.error(err.issues)
    return hxErr('db', err)
  }
  logger.debug('loaded fills with an expired filter:', list.length)

  return hxOk((<TableView list={list} isMobile={ses.isMobile} />) as string)
}

function TableView({ list, isMobile }: { list: FilterExpiredView[]; isMobile: boolean }) {
  return (
    <Column id="1" pad="small">
      <TableBox>
        <table class={`stats min border small-space`}>
          <thead class="stats fixed glass">
            <tr>
              <th>date</th>
              <th>tank</th>
              <th>owner</th>
              <th>filled by</th>
              <th>gas</th>
              <th>compressor</th>
              <th>hours</th>
              <th>filter due</th>
              <th>over</th>
            </tr>
          </thead>
          <tbody class="stats">
            {list.length === 0 && (
              <tr class="htable">
                <td colspan="9">No fills with an expired filter</td>
              </tr>
            )}
            {list.map((t) => (
              <tr class="htable min">
                <td>{fmtDate(t.startedAt, isMobile ? 'yy-MM-DD' : 'YYYY-MM-DD hh:mm')}</td>
                <td>{tankName(t.tank, t.tankDeleted)}</td>
                <td>{e`${t.owner}`}</td>
                <td>{e`${t.filledBy}`}</td>
                <td>{t.gas}</td>
                <td>{e`${t.compressor}`}</td>
                <td>{t.compressorHours}</td>
                <td>{t.filterDue}</td>
                <td>{t.hoursOver}</td>
              </tr>
            ))}
          </tbody>
          <tfoot class="fixed stats glass">
            <tr>
              <th class="no-wrap" id={ID.tableTotal}>
                Total: {list.length}
              </th>
              <th colspan="8"></th>
            </tr>
          </tfoot>
        </table>
      </TableBox>
      <div class="max"></div>
    </Column>
  )
}
