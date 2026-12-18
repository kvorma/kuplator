// The data shared by all users, read from the SQL views (one View per view, see view.ts), and the hourly cleanup.
// The fills of one user are read in srvs/user.ts; statistics are computed in SQL.

import { and, eq, gt, lt, max } from 'drizzle-orm'
import {
  compressorsView,
  fills,
  fillslogView,
  fleet,
  kupleros,
  logbookView,
  maintenance,
  maintenanceView,
  photosView,
  registryView,
  validations,
} from '@/db/schemas/schema'
import {
  compressorViewZchema,
  fillslogViewZchema,
  fleetZchema,
  logbookViewZchema,
  maintenanceViewZchema,
  photosViewZchema,
  registryViewZchema,
} from '@/db/validation'
import type { SelectItem } from '@/htmx/types'
import { db, logger } from '@/main'
import { View } from './view'

const LIMIT = 1000 // rows of a list

export class Views {
  // views.<key>.list (all rows) and views.<key>.byId(id), read from the db at each use
  readonly compressors = new View(
    compressorsView.id,
    (w, n) => db.select().from(compressorsView).where(w).limit(n).all(),
    compressorViewZchema,
    LIMIT
  )
  readonly maintenance = new View(
    maintenanceView.id,
    (w, n) => db.select().from(maintenanceView).where(w).limit(n).all(),
    maintenanceViewZchema,
    LIMIT
  )
  readonly logbook = new View(
    logbookView.id,
    (w, n) => db.select().from(logbookView).where(w).limit(n).all(),
    logbookViewZchema,
    LIMIT
  )
  readonly photos = new View(
    photosView.id,
    (w, n) => db.select().from(photosView).where(w).limit(n).all(),
    photosViewZchema,
    LIMIT
  )
  // the compressor log: about 2 years of fills
  readonly fillslog = new View(
    fillslogView.id,
    (w, n) => db.select().from(fillslogView).where(w).limit(n).all(),
    fillslogViewZchema,
    2000
  )
  readonly fleet = new View(fleet.id, (w, n) => db.select().from(fleet).where(w).limit(n).all(), fleetZchema, LIMIT)
  readonly registry = new View(
    registryView.id,
    (w, n) => db.select().from(registryView).where(w).limit(n).all(),
    registryViewZchema,
    LIMIT
  )

  async deleteExpired() {
    const now = new Date()
    // signups that were not confirmed in time. Such a user never logged in, so there is no data
    // that refers to the row (sessions, userprefs and validations go with it: ON DELETE CASCADE)
    const users = await db
      .delete(kupleros)
      .where(and(lt(kupleros.expiresAt, now), eq(kupleros.activated, false)))
      .returning()
    logger.debug('expired from kupleros table:', users.length)
    // used links are deleted when used, the rest here
    const links = await db.delete(validations).where(lt(validations.expiresAt, now)).returning()
    logger.debug('expired from validations table:', links.length)
  }

  // Derived data

  // names for <Select>s and radios
  get compressorNames(): SelectItem[] {
    return this.compressors.list.map((c) => ({ id: c.id, name: c.label }))
  }
  get fleetNames(): SelectItem[] {
    return this.fleet.list.map((s) => ({ id: s.id, name: s.name }))
  }

  photosOfLog(logId: number) {
    return this.photos.where(eq(photosView.logId, logId))
  }

  tanksOf(ownerId: number) {
    return this.registry.where(eq(registryView.ownerId, ownerId))
  }

  // latest known hours of a compressor: its own counter (set by hand), its newest fills and services.
  // Only the fills of the last 2 years: the hours are typed by hand, and an old typo must not stay the highest for good
  compressorHours(id: number) {
    const since = new Date(Date.now() - 2 * 365 * 86_400_000)
    const fill = db
      .select({ hours: max(fills.compressorHours) })
      .from(fills)
      .where(and(eq(fills.compressorId, id), gt(fills.startedAt, since)))
      .get()
    const service = db
      .select({ hours: max(maintenance.hours) })
      .from(maintenance)
      .where(eq(maintenance.compressorId, id))
      .get()
    return Math.max(this.compressors.byId(id)?.hours ?? 0, fill?.hours ?? 0, service?.hours ?? 0)
  }
}
