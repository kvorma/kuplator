import { hxErr, hxFieldErr, hxStore } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import { db, logger, views } from '@/main'
import { fillsPage } from './index'
import { fillsModal } from './modals'
import { compressors, fills, registry } from '@/db/schemas/schema'
import { fillsInsertZchema, fillsUpdateZchema, toGas, toInt, toString } from '@/db/validation'
import { eq } from 'drizzle-orm'
import type { PageOps } from '@/htmx/ctrl/ops'
import { REMOVED } from '@/db/ids'
import { emptyFilling } from '@/srvs/types'
import { searchTanks, selectPool, tankPicker, pickTank } from './tankPicker'
import { parseDateTime } from '@/lib/utils'

// All operations of the fills page: op name -> function.
// The page of its own exists on mobile only. Wider displays show fills on the tanks page
// (hxGet.ts redirects tab / refresh there), and the tank select posts to tanks.

export const fillsOps = {
  get: {
    tab: fillsPage, //             whole page (tab switch)
    refresh: fillsPage, //         whole page (after an update)
    new: fillsModal, //            empty fill form, also opened by the fill timer button
    edit: fillsModal, //           fill form for ?id=
    select: tankPicker, //   tank picker in the modal: a picked tank starts the fill timer
    reselect: tankPicker, // tank picker in the popup over the fill form: changes the form's tank
  },
  post: {
    new: saveFill, //         submit fill form
    edit: saveFill,
    search: searchTanks, // tank picker: active search (?mode=start|form)
    pool: selectPool, //      tank picker: own, rental, all or guest tanks
    tank: pickTank, //    tank picker: a tank was picked
  },
} satisfies PageOps

//** POST operations

// update fill (id) or add a new one (no id), then refresh the page.
// The browser checks the required fields and the number ranges; the server checks what the browser cannot
// know (an own fill, an own tank, an existing compressor). The Zod parse in hxStore reports anything else.

async function saveFill({ form, ses }: PostProps) {
  logger.debug('saveFill:', Object.fromEntries(form.entries()))
  await ses.user.preloadCaches() // see fillsModal
  const id = toInt(form.get('id'))
  const tankId = toInt(form.get('tankid')) // any tank: own, rental, another member's or the guest tank
  if (id && !ses.user.getFillById(id)) return hxErr('id')
  if (!tankId || tankId === REMOVED || !views.registry.byId(tankId)) return hxErr('form', 'tank')
  if (!views.compressors.byId(toInt(form.get('compressor')) ?? 0)) return hxFieldErr('compressor', 'form')
  if (!toInt(form.get('hours'))) return hxFieldErr('hours', 'form')

  const values = {
    compressorHours: toInt(form.get('hours')),
    compressorId: toInt(form.get('compressor')),
    gas: toGas(form.get('gas')),
    gasmix: toString(form.get('gasmix'), 'short', true),
    notes: toString(form.get('notes'), 'long', true),
    pressure: toInt(form.get('pressure')),
    tankId,
    userId: ses.user.id,
    endedAt: id ? undefined : new Date(),
    startedAt: parseDateTime(form.get('date'), form.get('time')),
  }

  logger.trace('fill id, values:', id, values)

  return hxStore('fills', 'Fill record updated', async () => {
    if (id) {
      await db.update(fills).set(fillsUpdateZchema.parse(values)).where(eq(fills.id, id))
    } else {
      await db.insert(fills).values(fillsInsertZchema.parse(values))
    }
    // a new fill ends the fill timer (in every session of the user); saving an edit leaves it running
    if (!id) ses.user.pers.filling = structuredClone(emptyFilling)
    if (values.tankId > 1000 && values.pressure) {
      logger.debug('Updating tank pressure in registry to', values.pressure)
      await db.update(registry).set({ pressureFilled: values.pressure }).where(eq(registry.id, values.tankId))
    }
    // update compressor hours if the user supplied value is close enough.
    // if it starts drifting, needs to be reset manually

    if (values.compressorId && values.compressorHours) {
      const comp = views.compressors.byId(values.compressorId)
      // forward only: editing an old fill must not turn the counter back
      const diff = comp ? values.compressorHours - comp.hours : 0
      if (comp && diff > 0 && diff < 5) {
        logger.debug(`Updating hours for compressor ${comp.label} to ${values.compressorHours}`)
        await db
          .update(compressors)
          .set({ hours: values.compressorHours })
          .where(eq(compressors.id, values.compressorId))
      }
    }
    // own fills and the registry (latest fill of the tank), the compressor log and hours
    await Promise.all([ses.user.reloadCaches(), views.reload('fillslog', 'compressors')])
  })
}
