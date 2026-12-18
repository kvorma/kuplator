import { createInsertSchema, createSelectSchema, createUpdateSchema } from 'drizzle-orm/zod'
import { isNumber, isString } from 'remeda'
import {
  compressorsView,
  devices,
  fills,
  fillslogView,
  fillsView,
  filterExpiredView,
  fleet,
  gases,
  inspectionsView,
  kupleros,
  locations,
  logbook,
  logbookView,
  maintenance,
  maintenanceView,
  motd,
  motdView,
  photosView,
  registry,
  registryView,
  roles,
  services,
} from './schemas/schema'
import * as z from 'zod'
import { logger } from '@/lib/logger'
import { createEnumConverter, createEnumGuard } from '@/types'

// Validation of what goes to and comes from the db. This file imports nothing that needs the app running
// (no @/main), so config.ts can use it.

// Reads: the rows of every view and stats query are parsed with these (srvs/view.ts, pages/stats/)

export const compressorViewZchema = z.array(createSelectSchema(compressorsView))
export const fillslogViewZchema = z.array(createSelectSchema(fillslogView))
export const fillsViewZchema = z.array(createSelectSchema(fillsView))
export const filterExpiredZchema = z.array(createSelectSchema(filterExpiredView))
export const fleetZchema = z.array(createSelectSchema(fleet))
export const inspectionsViewZchema = z.array(createSelectSchema(inspectionsView))
export const kupleroZchema = z.array(createSelectSchema(kupleros))
export const logbookViewZchema = z.array(createSelectSchema(logbookView))
export const maintenanceViewZchema = z.array(createSelectSchema(maintenanceView))
export const motdViewZchema = z.array(createSelectSchema(motdView))
export const photosViewZchema = z.array(createSelectSchema(photosView))
export const registryViewZchema = z.array(createSelectSchema(registryView))

// Writes: the values of an insert or update are parsed with these just before the query

export const fillsInsertZchema = createInsertSchema(fills)
export const fillsUpdateZchema = createUpdateSchema(fills)
export const logsInsertZchema = createInsertSchema(logbook)
export const logsUpdateZchema = createUpdateSchema(logbook)
export const motdInsertZchema = createInsertSchema(motd)
export const registryInsertZchema = createInsertSchema(registry)
export const registryUpdateZchema = createUpdateSchema(registry)
export const userInsertZchema = createInsertSchema(kupleros)
export const workInsertZchema = createInsertSchema(maintenance)
export const workUpdateZchema = createUpdateSchema(maintenance)

// DB enums: guards and converters (the app's own value sets are in src/types.ts)

export const isDevices = createEnumGuard(devices.enumValues)
export const isGases = createEnumGuard(gases.enumValues)
export const isLocations = createEnumGuard(locations.enumValues)
export const isService = createEnumGuard(services.enumValues)

export const toDevice = createEnumConverter(devices.enumValues)
export const toGas = createEnumConverter(gases.enumValues)
export const toLocation = createEnumConverter(locations.enumValues)
export const toRole = createEnumConverter(roles.enumValues)
export const toService = createEnumConverter(services.enumValues)

// password length: toString(.., 'passwd') checks it, the forms get it as a pattern (htmx/config.tsx).
// 8 is relaxed for development.
export const PasswordLength = { min: 8, max: 32 } as const

type Kind = 'name' | 'email' | 'passwd' | 'url' | 'short' | 'long'

// Text from the forms: surrounding white space is removed (browser autocomplete adds it) and a
// name gets single spaces only. A password is taken as typed. A nullable field that is
// empty (or only white space) gives null.

export function toString(str: unknown, kind: Kind): string | undefined
export function toString(str: unknown, kind: Kind, nullable: boolean): string | undefined | null
export function toString(str: unknown, kind: Kind, nullable = false): string | undefined | null {
  if (isString(str) && kind !== 'passwd') {
    str = str.trim()
    if (kind === 'name') str = (str as string).replace(/\s+/g, ' ')
  }
  if (nullable && (str === '' || str === null)) return null

  let res: z.ZodSafeParseResult<string | undefined> | undefined
  if (kind === 'name') res = z.string().min(2).max(50).safeParse(str)
  if (kind === 'short') res = z.string().max(50).safeParse(str)
  if (kind === 'long') res = z.string().max(1000).safeParse(str)
  if (kind === 'email') res = z.email({ pattern: z.regexes.html5Email }).max(100).toLowerCase().safeParse(str)
  if (kind === 'passwd') res = z.string().min(PasswordLength.min).max(PasswordLength.max).safeParse(str)
  if (kind === 'url') res = z.url().safeParse(str)
  if (!res) return undefined
  if (res.success) {
    return res.data
  } else {
    logger.warn('validation failed for', kind, z.prettifyError(res.error))
    return undefined
  }
}

// WIP: most fields (compressorHours) need only 1hr resolution, but let's
// store in seconds and accept
// 1.5 -> 1.5h -> 5400s
// 30m -> 1800s
// 1h30m -> 5400s

export const toSeconds = (n: unknown): number | undefined => {
  let res
  if (isString(n)) {
    try {
      res = Temporal.Duration.from(`PT${n}`).total('seconds')
    } catch {
      const t = parseFloat(n)
      res = Number.isNaN(t) ? undefined : Math.floor(t * 3600)
    }
  }
  return res === undefined || res < 0 ? undefined : res
}

export const toInt = (n: unknown): number | undefined => {
  if (isNumber(n)) return Math.floor(n)
  if (isString(n)) {
    // the number at the start: '12' -> 12, '-5' -> -5, '12.7' -> 12, 'abc' -> undefined
    const [digits] = n.match(/^\s*-?\d+/) ?? ['']
    const res = parseInt(digits, 10)
    return Number.isNaN(res) ? undefined : res
  }
  return undefined
}
