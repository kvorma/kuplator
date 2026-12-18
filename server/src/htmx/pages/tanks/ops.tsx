import { hxErr, hxFieldErr, hxOk, hxStore } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'

import { db, logger, views } from '@/main'
import { tanksPage } from './index'
import { gasmixPopup, metaPopup, tanksModal } from './modals'
import { registry } from '@/db/schemas/schema'
import { eq } from 'drizzle-orm'
import { toGas, toInt, toLocation, toString, registryInsertZchema, registryUpdateZchema } from '@/db/validation'
import type { PageOps } from '@/htmx/ctrl/ops'
import type { Session } from '@/srvs/session'
import { isNullish } from 'remeda'
import { sameName } from '@/lib/names'
import { parseDateTime } from '@/lib/utils'

// All operations of the tanks page: op name -> function

export const tanksOps = {
  get: {
    tab: tanksPage, //          whole page (tab switch)
    refresh: tanksPage, //      whole page (after an update)
    new: tanksModal, //         empty tank form
    edit: tanksModal, //        tank form for ?id= or the selected tank
    gasmix: gasmixPopup, //     quick edit popups on the tank card
    meta: metaPopup,
  },
  post: {
    select1: selectTank, //     tank picked from the select menu or by clicking a card
    // start: startFill, //        Start button: start the fill timer
    new: saveTank, //           submit tank form
    edit: saveTank,
    delete: deleteTank, //      Delete button in the tank form
    gasmix: setGasmix, //       submit quick edit popups
    meta: setMeta,
    pressure: setPressure,
  },
} satisfies PageOps

//** POST operations

function selectTank({ form, ses }: PostProps) {
  const id = toInt(form.get('select1'))
  if (id === undefined) return hxErr('id')

  ses.eph.selectedTankId = id
  return hxOk()
}

// function startFill({ form, ses }: PostProps) {
//   const id = toInt(form.get('select1'))
//   if (id === undefined) return hxErr('id')

//   ses.user.pers.filling.start = Date.now()
//   ses.user.pers.filling.ongoing = true
//   ses.user.pers.filling.tankId = id
//   return hxOk(<TimerButton started={ses.user.pers.filling.start} />)
// }

function saveTank({ form, ses }: PostProps) {
  const id = toInt(form.get('id'))
  if (isNullish(id)) return hxErr('form')

  const gasmix = toString(form.get('gasmix'), 'short', true)
  const inspectionDue = parseDateTime(form.get('inspect'), '12:00')
  if (!inspectionDue) return hxFieldErr('inspect', 'form')

  const label = toString(form.get('name'), 'name')
  if (!label) return hxFieldErr('name', 'form')

  // the name (label) must not be used by another tank of the user. The tank itself is
  // skipped, so a change in case only ('foo' -> 'Foo') is fine
  if (ses.user.tankNames.some((t) => t.id !== id && sameName(t.name, label))) {
    return hxFieldErr('name', 'reserved')
  }
  return storeTank(ses, id, {
    gasmix,
    inspectionDue,
    label,
    location: toLocation(form.get('location')),
    measuredAt: gasmix ? new Date() : undefined,
    meta: toString(form.get('notes'), 'long', true),
    ownerId: id ? undefined : ses.user.id, // an update never changes the owner
    pressureFilled: toInt(form.get('pressuref')),
    pressureRated: toInt(form.get('pressurer')),
    type: toGas(form.get('type')),
    volume: toInt(form.get('volume')),
  })
}

function deleteTank({ params, ses }: PostProps) {
  const id = toInt(params.get('id'))
  if (!id) return hxErr('id')
  if (!ses.user.getTankById(id)) return hxErr('auth') // own tanks only

  return hxStore('tanks', 'Record deleted', async () => {
    await db.update(registry).set({ deleted: true }).where(eq(registry.id, id))
    ses.eph.selectedTankId = 0
    await Promise.all([ses.user.reloadCaches(), views.reload('fillslog')]) // the compressor log marks it deleted
  })
}

function setGasmix({ form, ses }: PostProps) {
  const id = toInt(form.get('id'))
  const gasmix = toString(form.get('gasmix'), 'short', true)
  if (!id || gasmix === undefined) return hxErr('form')

  return storeTank(ses, id, { gasmix, measuredAt: new Date(), pressureFilled: toInt(form.get('pressure')) })
}

function setMeta({ form, ses }: PostProps) {
  const id = toInt(form.get('id'))
  const meta = toString(form.get('meta'), 'long', true)
  if (!id || meta === undefined) return hxErr('form')

  return storeTank(ses, id, { meta })
}

function setPressure({ form, ses }: PostProps) {
  const id = toInt(form.get('id'))
  if (!id) return hxErr('form')

  return storeTank(ses, id, { pressureFilled: toInt(form.get('pressure')) })
}

//** helpers

// update tank (id) or add a new one (no id), then refresh the page. The id comes from the form, so it is
// checked here: only the owner may update a tank (getTankById finds own tanks only)

function storeTank(ses: Session, id: number | undefined, values: Partial<typeof registry.$inferInsert>) {
  logger.debug('tank id, values:', id, values)
  if (id && !ses.user.getTankById(id)) return hxErr('auth')
  return hxStore('tanks', 'Updates stored', async () => {
    if (id) {
      await db.update(registry).set(registryUpdateZchema.parse(values)).where(eq(registry.id, id))
    } else {
      await db.insert(registry).values(registryInsertZchema.parse(values))
    }
    await Promise.all([ses.user.reloadCaches(), views.reload('fillslog')]) // the compressor log shows tank names
  })
}
