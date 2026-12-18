import { ID } from '@/dom'
import { inspectionsView } from '@/db/schemas/schema'
import type { InspectionsView } from '@/db/types'
import { inspectionsViewZchema } from '@/db/validation'
import { Column, TableBox } from '@/html/page'
import { hxErr, hxOk } from '@/htmx/lib/result'
import { e, fmtDate } from '@/lib/utils'
import { db, logger } from '@/main'
import * as z from 'zod'

export async function inspectionsPage() {
  let expired: InspectionsView[]
  try {
    expired = inspectionsViewZchema.parse(await db.select().from(inspectionsView))
  } catch (err) {
    if (err instanceof z.ZodError) {
      logger.error(err.issues)
    }
    return hxErr('db', err)
  }
  logger.debug('loaded expiry list:', expired.length)

  const html = (<TableView list={expired} />) as string

  return hxOk(html)
}

function TableView({ list }: { list: InspectionsView[] }) {
  return (
    <Column id="1" pad="small">
      <TableBox>
        <table class={`stats min border small-space`}>
          <thead class="stats fixed glass">
            <tr>
              <th>name</th>
              <th>owner</th>
              <th>expiry</th>
            </tr>
          </thead>
          <tbody class="stats">
            {list.map((t) => (
              <tr class="htable min">
                <td>{e`${t.label}`}</td>
                <td>{e`${t.owner}`}</td>
                <td>{fmtDate(t.due, 'YYYY-MM')}</td>
              </tr>
            ))}
          </tbody>
          <tfoot class="fixed stats glass">
            <tr>
              <th class="no-wrap" id={ID.tableTotal}>
                Total: {list.length}
              </th>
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
