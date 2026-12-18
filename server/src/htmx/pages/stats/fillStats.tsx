import { ID } from '@/dom'
import { Column, TableBox } from '@/html/page'
import { hxErr, hxOk } from '@/htmx/lib/result'
import type { GetProps } from '@/htmx/types'
import { e } from '@/lib/utils'
import { fills, kupleros } from '@/db/schemas/schema'
import { db, logger } from '@/main'
import { and, count, desc, eq, gte, lt } from 'drizzle-orm'
import * as z from 'zod'

interface FillStats {
  id: number
  name: string
  count: number
}

const fillStatsZchema = z.array(
  z.object({
    id: z.number(),
    name: z.string(),
    count: z.number(),
  })
)

export async function fillStatsPage({ ep, ses }: GetProps) {
  const y = getYear(ep)
  const cid = ses.eph.selectedCompId
  let list: FillStats[]
  try {
    list = fillStatsZchema.parse(await fillsPerMember(y, cid))
  } catch (err) {
    if (err instanceof z.ZodError) {
      logger.error(err.issues)
    }
    return hxErr('db', err)
  }
  logger.debug('loaded fill statistics:', list.length)

  const html = (<TableView list={list} />) as string

  return hxOk(html)
}

// Fills per member in one calendar year, most first, optionally on one compressor (0: all). Disabled members are
// left out. The year runs in Finnish time, whatever the server's time zone is.
function fillsPerMember(year: number, compressorId: number) {
  const start = (y: number) =>
    new Date(Temporal.ZonedDateTime.from({ year: y, month: 1, day: 1, timeZone: 'Europe/Helsinki' }).epochMilliseconds)
  const n = count()
  return db
    .select({ id: fills.userId, name: kupleros.name, count: n })
    .from(fills)
    .innerJoin(kupleros, eq(fills.userId, kupleros.id))
    .where(
      and(
        gte(fills.startedAt, start(year)),
        lt(fills.startedAt, start(year + 1)),
        eq(kupleros.disabled, false),
        compressorId === 0 ? undefined : eq(fills.compressorId, compressorId)
      )
    )
    .groupBy(fills.userId, kupleros.name)
    .orderBy(desc(n))
}

function TableView({ list }: { list: FillStats[] }) {
  return (
    <Column id="1" pad="small">
      <TableBox>
        <table class={`stats min border small-space`}>
          <thead class="stats fixed glass">
            <tr>
              <th>name</th>
              <th>count</th>
            </tr>
          </thead>
          <tbody class="stats">
            {list.map((t) => (
              <tr class="htable min">
                <td>{e`${t.name}`}</td>
                <td>{t.count}</td>
              </tr>
            ))}
          </tbody>
          <tfoot class="fixed stats glass">
            <tr>
              <th class="no-wrap" id={ID.tableTotal}>
                Total: {list.length}
              </th>
              <th></th>
            </tr>
          </tfoot>
        </table>
      </TableBox>
      <div class="max"></div>
    </Column>
  )
}

function getYear(rel: string) {
  const year = Temporal.Now.plainDateISO('Europe/Helsinki').year
  return rel === 'last' ? year - 1 : year
}
