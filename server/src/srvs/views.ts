// The caches shared by all users (one Cached per view, see cache.ts) and the hourly cleanup.
// Writes go straight to the base tables, so a cache has old data until reload() is called.
// The fills of each user are cached per user (srvs/user.ts); statistics are computed in SQL.

import { and, eq, lt } from 'drizzle-orm'
import {
  compressorsView,
  fillslogView,
  fleet,
  kupleros,
  logbookView,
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
import { Cached } from './cache'

const LIMIT = 1000 // rows per shared cache
const LIMITS: Partial<Record<CacheKey, number>> = { fillslog: 2000 } // the compressor log: about 2 years of fills
const Caches = ['compressors', 'maintenance', 'logbook', 'photos', 'fillslog', 'fleet', 'registry'] as const

export type CacheKey = (typeof Caches)[number]

export class Views {
  // views.<key>.list (all rows) and views.<key>.byId(id)
  readonly compressors = new Cached(
    'compressors',
    (n) => db.select().from(compressorsView).limit(n),
    compressorViewZchema
  )
  readonly maintenance = new Cached(
    'maintenance',
    (n) => db.select().from(maintenanceView).limit(n),
    maintenanceViewZchema
  )
  readonly logbook = new Cached('logbook', (n) => db.select().from(logbookView).limit(n), logbookViewZchema)
  readonly photos = new Cached('photos', (n) => db.select().from(photosView).limit(n), photosViewZchema)
  readonly fillslog = new Cached('fillslog', (n) => db.select().from(fillslogView).limit(n), fillslogViewZchema)
  readonly fleet = new Cached('fleet', (n) => db.select().from(fleet).limit(n), fleetZchema)
  readonly registry = new Cached('registry', (n) => db.select().from(registryView).limit(n), registryViewZchema)

  // reload the given caches (all without arguments), e.g. after a write: views.reload('logbook')
  async reload(...keys: CacheKey[]) {
    const all: CacheKey[] = [...Caches]
    await Promise.all((keys.length ? keys : all).map((k) => this[k].load(LIMITS[k] ?? LIMIT)))
  }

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

  // Derived data. Plain lists and rows: views.<key>.list / .byId(id)

  // names for <Select>s and radios
  get compressorNames(): SelectItem[] {
    return this.compressors.list.map((c) => ({ id: c.id, name: c.label }))
  }
  get fleetNames(): SelectItem[] {
    return this.fleet.list.map((s) => ({ id: s.id, name: s.name }))
  }

  photosOfLog(logId: number) {
    return this.photos.list.filter((p) => p.logId === logId)
  }

  tanksOf(ownerId: number) {
    return this.registry.list.filter((t) => t.ownerId === ownerId)
  }

  // latest known hours of a compressor: its own counter (set by hand), its newest fills and services
  compressorHours(id: number) {
    let hours = this.compressors.byId(id)?.hours ?? 0
    for (const f of this.fillslog.list) if (f.compId === id && f.compHours > hours) hours = f.compHours
    for (const m of this.maintenance.list) if (m.compressorId === id && m.hours > hours) hours = m.hours
    return hours
  }
}
