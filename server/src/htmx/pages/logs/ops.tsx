import { hxErr, hxOk, hxStore } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import { auth, db, logger, views } from '@/main'
import { toInt, toString, logsInsertZchema, logsUpdateZchema } from '@/db/validation'
import { logsPage } from './index'
import { fixPopup, logModal } from './modals'
import { logbook } from '@/db/schemas/schema'
import { eq } from 'drizzle-orm'
import { deletePhotos, receivePhoto, storePhotos } from './photos'
import * as z from 'zod'
import type { PageOps } from '@/htmx/ctrl/ops'

// All operations of the ship's log page: op name -> function

export const logsOps = {
  get: {
    tab: logsPage, //      whole page (tab switch)
    refresh: logsPage, //  whole page (after an update)
    new: logModal, //         empty log entry form
    edit: logModal, //        log entry form for ?id=
    fix: fixPopup, //         popup: mark the issue in ?id= open or fixed
  },
  post: {
    select1: selectShip, //   boat picked from the select menu
    select2: selectIssues, // open / all issues picked from the select menu
    new: saveLog, //          submit log entry form
    edit: saveLog,
    delete: deleteLog, //     Delete button in the log entry form
    fix: setFixed, //         submit the issue popup
    media: receivePhoto, //   photo picked or taken in the log entry form
  },
} satisfies PageOps

//** POST operations

function selectShip({ form, ses }: PostProps) {
  const id = toInt(form.get('select1'))
  if (id === undefined) return hxErr('id')

  ses.eph.selectedShip = id
  return hxOk()
}

function selectIssues({ form, ses }: PostProps) {
  ses.eph.selectedIssues = form.get('select2') as string
  return hxOk()
}

// update the log entry in ?id= (op=edit) or add a new one (op=new), store its photos, then refresh the page.
// The id comes with the request, not from the session: two tabs of one login share the session.

async function saveLog({ form, params, ses }: PostProps) {
  const edit = params.get('op') === 'edit'
  const id = edit ? (toInt(params.get('id')) ?? 0) : 0
  const skipperId = edit ? views.logbook.byId(id)?.skipperId : ses.user.id
  if (!skipperId) return hxErr('id')

  // only the author of the entry (or admin) can update it, anyone can insert a new one
  if (id && !auth.hasPermission(ses.user, skipperId, 'admin')) {
    ses.eph.photos = []
    return hxErr('auth')
  }

  // fixedAt / fixedBy are not set here: the form has no such field (see setFixed).
  // The date is set when the entry is created, an edit keeps it
  const values: z.infer<typeof logsUpdateZchema> = {
    skipperId,
    date: id ? undefined : new Date(),
    shipId: toInt(form.get('select1')),
    engineHours: toInt(form.get('ehours')),
    fuelUsed: toInt(form.get('fuelu')),
    fuelFilled: toInt(form.get('fuelf')),
    route: toString(form.get('route'), 'short'),
    issues: toString(form.get('issues'), 'long', true),
    notes: toString(form.get('notes'), 'long'),
  }
  logger.debug('log id, values:', id, values)

  const result = await hxStore('logs', 'Updates stored', async () => {
    if (id) {
      await db.update(logbook).set(logsUpdateZchema.parse(values)).where(eq(logbook.id, id))
      await storePhotos(ses, id)
    } else {
      const res = await db.insert(logbook).values(logsInsertZchema.parse(values)).returning({ newId: logbook.id })
      if (res[0]?.newId) await storePhotos(ses, res[0].newId)
    }
    await views.reload('logbook')
  })
  ses.eph.photos = [] // pending photos are dropped also when the save failed
  return result
}

// mark issue as fixed or open and store the fix note. Available for record owner and privileged users.
// The issue text itself is not changed here: it belongs to the author (saveLog)

function setFixed({ form, params, ses }: PostProps) {
  const id = toInt(params.get('id'))
  const log = views.logbook.byId(id ?? 0)
  if (!id || !log) return hxErr('id')
  if (!auth.hasPermission(ses.user, log.skipperId, 'staff')) return hxErr('auth')

  const fixed = form.get('fixed') === 'on'
  const values = {
    fixedAt: fixed ? new Date() : null,
    fixedBy: fixed ? ses.user.id : null,
    fixNote: toString(form.get('fixnote'), 'long', true), // kept when the issue is opened again
  }
  logger.debug('setFixed:', id, values)
  return hxStore('logs', 'Updates stored', async () => {
    await db.update(logbook).set(logsUpdateZchema.parse(values)).where(eq(logbook.id, id))
    await views.reload('logbook')
  })
}

// only the skipper (and admin) who wrote the entry can delete it

function deleteLog({ params, ses }: PostProps) {
  const id = toInt(params.get('id'))
  const log = views.logbook.byId(id ?? 0)
  if (!id || !log) return hxErr('id')

  if (!auth.hasPermission(ses.user, log.skipperId, 'admin')) return hxErr('auth')

  const photos = views.photosOfLog(id).map((p) => p.name)
  return hxStore('logs', 'Record deleted', async () => {
    await db.delete(logbook).where(eq(logbook.id, id))
    //fk_photos_logbook" FOREIGN KEY (log_id) REFERENCES logbook(id) ON DELETE CASCADE
    await deletePhotos(photos)
    await views.reload('logbook')
  })
}
