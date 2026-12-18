import { hxErr, hxFieldErr, hxOk, hxStore } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'

import { auth, db, logger, views } from '@/main'
import { compsPage } from './index'
import { hoursPopup, metaPopup, serviceModal } from './modals'
import { compressors, maintenance } from '@/db/schemas/schema'
import { toInt, toService, toString, workInsertZchema, workUpdateZchema } from '@/db/validation'
import { eq } from 'drizzle-orm'
import type { PageOps } from '@/htmx/ctrl/ops'

// All operations of the compressors page: op name -> function

export const compsOps = {
  get: {
    tab: compsPage, //      whole page (tab switch)
    refresh: compsPage, //  whole page (after an update)
    work: serviceModal, //        service record form: ?id= or a new one
    hours: hoursPopup, //         quick edit popups on the compressor card
    meta: metaPopup,
  },
  post: {
    select1: selectCompressor, // compressor picked from the select menu or by clicking a card
    work: saveService, //         submit service record form
    hours: setHours, //           submit quick edit popups
    meta: setMeta,
  },
} satisfies PageOps

//** POST operations

function selectCompressor({ form, ses }: PostProps) {
  const id = toInt(form.get('select1'))
  if (id === undefined) return hxErr('id')

  ses.eph.selectedCompId = id
  return hxOk()
}

// update service record (id) or add a new one (no id), then refresh the page

function saveService({ form, ses }: PostProps) {
  const id = toInt(form.get('id'))
  // everyone can add, only staff can edit
  if (id) {
    const curr = views.maintenance.byId(id)
    if (curr && !auth.hasPermission(ses.user, curr.kupleroId, 'staff')) return hxErr('auth')
  }
  const work = {
    kupleroId: ses.user.id,
    compressorId: toInt(form.get('compressor')),
    type: toService(form.get('service')),
    hours: toInt(form.get('hours')),
    interval: toInt(form.get('interval')),
    notes: toString(form.get('notes'), 'long', true),
  }
  logger.debug('service id, values:', id, work)

  return hxStore('comps', 'Updates stored', async () => {
    if (id) {
      await db.update(maintenance).set(workUpdateZchema.parse(work)).where(eq(maintenance.id, id))
    } else {
      await db.insert(maintenance).values(workInsertZchema.parse(work))
    }
    await views.reload('maintenance')
  })
}

function setHours({ form }: PostProps) {
  const id = toInt(form.get('id'))
  const hours = toInt(form.get('hours'))
  if (!id) return hxErr('id')
  if (hours === undefined) return hxFieldErr('hours', 'form')

  return updateCompressor(id, { hours })
}

function setMeta({ form }: PostProps) {
  const id = toInt(form.get('id'))
  const meta = toString(form.get('meta'), 'long', true)
  if (!id || meta === undefined) return hxErr('form')

  return updateCompressor(id, { meta })
}

//** helpers

function updateCompressor(id: number, values: { hours?: number; meta?: string | null }) {
  return hxStore('comps', 'Updates stored', async () => {
    await db.update(compressors).set(values).where(eq(compressors.id, id))
    await views.reload('compressors')
  })
}
