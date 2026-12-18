// Drizzle schema of the SQLite database. Written by hand: the database is created by sql/sqlite/*.sql, which is
// the source of truth, and this file must match it (names, types, NOT NULL).
//
// - timestamps: INTEGER milliseconds, read as Date ('timestamp_ms')
// - booleans: INTEGER 0 / 1, read as boolean
// - enums: TEXT with a CHECK in the database. The value lists are here as `x.enumValues`, the shape the Postgres
//   enums had, so the guards and types (db/validation.ts, db/types.ts) take them from one place
// - JSON: TEXT, read and written as objects
// - views: `.existing()`, their SQL is only in sql/sqlite/30_views.sql. The database has no NOT NULL flags for
//   view columns: .notNull() here is written by hand, and a wrong one makes every read of that view fail
//   (srvs/view.ts). A column from the optional side of a LEFT JOIN can always be NULL.

import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, sqliteView, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { BackgroundInDb, MiscInDb, ModesInDb } from '@/db/types'
import type { UserAgent } from '@/types'

const enumOf = <const T extends readonly [string, ...string[]]>(enumValues: T) => ({ enumValues })

export const roles = enumOf(['admin', 'staff', 'kuplero', 'guest', 'demo', 'nobody'])
export const gases = enumOf(['Air', 'N32', 'N50', 'O2', 'TMX', 'Ar'])
export const locations = enumOf(['kammio', 'kotona', 'varastolla', 'muualla'])
export const services = enumOf(['filter', 'oil', 'service', 'repair'])
export const devices = enumOf(['mobile', 'tablet', 'large'])

// column helpers.
// id: declared generated, though the database makes it with AUTOINCREMENT: Drizzle then leaves it out of every
// insert and of the insert / update types and Zod schemas, as it did with Postgres' GENERATED ALWAYS AS IDENTITY.
// The app's values often carry id 0 ('new'), which SQLite would store as it is. The expression is never used: the
// tables come from sql/sqlite/, not from Drizzle.
const id = () =>
  integer()
    .primaryKey({ autoIncrement: true })
    .generatedAlwaysAs(sql`rowid`)
const time = (name: string) => integer(name, { mode: 'timestamp_ms' })
const bool = (name?: string) => (name ? integer(name, { mode: 'boolean' }) : integer({ mode: 'boolean' }))
const now = sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`

export const compressors = sqliteTable('compressors', {
  id: id(),
  label: text().notNull(),
  model: text().notNull(),
  hours: integer().notNull(),
  meta: text(),
  location: text({ enum: locations.enumValues }).notNull(),
  createdAt: time('created_at').default(now),
  updatedAt: time('updated_at').default(now),
})

export const kupleros = sqliteTable(
  'kupleros',
  {
    id: id(),
    name: text().notNull().unique(),
    email: text().notNull(),
    activated: bool().default(false).notNull(),
    disabled: bool().default(false).notNull(),
    deleted: bool().default(false).notNull(),
    role: text({ enum: roles.enumValues }).notNull(),
    pwHash: text('pw_hash').notNull(),
    createdAt: time('created_at').default(now).notNull(),
    updatedAt: time('updated_at').default(now).notNull(),
    expiresAt: time('expires_at'),
  },
  (table) => [
    uniqueIndex('kupleros_email_lower_key').on(sql`lower(${table.email})`),
    uniqueIndex('kupleros_name_lower_key').on(sql`lower(${table.name})`).where(sql`NOT deleted`),
  ]
)

export const fleet = sqliteTable('fleet', {
  id: id(),
  name: text().notNull().unique(),
  createdAt: time('created_at').default(now),
  updatedAt: time('updated_at').default(now),
})

export const registry = sqliteTable(
  'registry',
  {
    id: id(),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => kupleros.id),
    label: text().notNull(),
    meta: text(),
    location: text({ enum: locations.enumValues }).notNull(),
    inspectionDue: time('inspection_due').notNull(),
    type: text({ enum: gases.enumValues }).notNull(),
    volume: integer().notNull(),
    pressureRated: integer('pressure_rated').notNull(),
    pressureFilled: integer('pressure_filled'),
    gasmix: text(),
    measuredAt: time('measured_at'),
    fillCount: integer('fill_count').default(0),
    deleted: bool().default(false).notNull(),
    createdAt: time('created_at').default(now),
    updatedAt: time('updated_at').default(now).notNull(),
  },
  (table) => [
    uniqueIndex('registry_owner_label_key')
      .on(table.ownerId, sql`lower(${table.label})`)
      .where(sql`NOT deleted`),
  ]
)

export const fills = sqliteTable('fills', {
  id: id(),
  compressorId: integer('compressor_id')
    .notNull()
    .references(() => compressors.id),
  compressorHours: integer('compressor_hours').notNull(),
  userId: integer('user_id')
    .notNull()
    .references(() => kupleros.id),
  tankId: integer('tank_id')
    .notNull()
    .references(() => registry.id),
  pressure: integer().notNull(),
  gas: text({ enum: gases.enumValues }).notNull(),
  gasmix: text(),
  notes: text(),
  startedAt: time('started_at').default(now).notNull(),
  endedAt: time('ended_at').default(now),
}, (table) => [
  index('fills_started_idx').on(table.startedAt),
  index('fills_user_idx').on(table.userId, table.startedAt),
  index('fills_tank_idx').on(table.tankId, table.startedAt, table.id),
])

export const logbook = sqliteTable('logbook', {
  id: id(),
  skipperId: integer('skipper_id')
    .notNull()
    .references(() => kupleros.id),
  shipId: integer('ship_id')
    .notNull()
    .references(() => fleet.id),
  date: time('date').default(now).notNull(),
  engineHours: integer('engine_hours').notNull(),
  fuelUsed: integer('fuel_used'),
  fuelFilled: integer('fuel_filled'),
  route: text().notNull(),
  issues: text(),
  fixedBy: integer('fixed_by').references(() => kupleros.id),
  fixedAt: time('fixed_at'),
  fixNote: text('fix_note'),
  notes: text(),
  createdAt: time('created_at').default(now),
  updatedAt: time('updated_at').default(now),
})

export const maintenance = sqliteTable('maintenance', {
  id: id(),
  compressorId: integer('compressor_id')
    .notNull()
    .references(() => compressors.id),
  kupleroId: integer('kuplero_id')
    .notNull()
    .references(() => kupleros.id),
  type: text({ enum: services.enumValues }).notNull(),
  hours: integer().notNull(),
  interval: integer().notNull(),
  notes: text(),
  createdAt: time('created_at').default(now).notNull(),
  updatedAt: time('updated_at').default(now),
})

export const motd = sqliteTable('motd', {
  id: id(),
  message: text().notNull(),
  audience: text({ enum: roles.enumValues }).notNull(),
  createdBy: integer('created_by').notNull(),
  deletedBy: integer('deleted_by').default(0).notNull(),
  validFrom: time('valid_from').default(now).notNull(),
  validUntil: time('valid_until')
    .default(sql`(CAST(unixepoch('subsec', '+7 days') * 1000 AS INTEGER))`)
    .notNull(),
  createdAt: time('created_at').default(now).notNull(),
})

export const photos = sqliteTable('photos', {
  id: id(),
  name: text().notNull().unique(),
  width: integer().notNull(),
  height: integer().notNull(),
  thumbnail: text().notNull(),
  logId: integer('log_id')
    .notNull()
    .references(() => logbook.id, { onDelete: 'cascade' }),
  createdAt: time('created_at').default(now),
})

export const sessions = sqliteTable('sessions', {
  token: text().primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => kupleros.id, { onDelete: 'cascade' }),
  deviceInfo: text('device_info', { enum: devices.enumValues }).notNull(),
  userAgent: text('user_agent', { mode: 'json' }).$type<UserAgent>().notNull(),
  revoked: bool().notNull(),
  seenAt: time('seen_at'),
  createdAt: time('created_at').default(now).notNull(),
  expiresAt: time('expires_at')
    .default(sql`(CAST(unixepoch('subsec', '+7 days') * 1000 AS INTEGER))`)
    .notNull(),
})

export const userprefs = sqliteTable('userprefs', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => kupleros.id, { onDelete: 'cascade' }),
  version: integer().notNull(),
  modes: text({ mode: 'json' }).$type<ModesInDb>().notNull(),
  dark: text({ mode: 'json' }).$type<BackgroundInDb>().notNull(),
  light: text({ mode: 'json' }).$type<BackgroundInDb>().notNull(),
  misc: text({ mode: 'json' }).$type<MiscInDb>().notNull(),
})

export const validations = sqliteTable('validations', {
  secret: text().primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => kupleros.id, { onDelete: 'cascade' }),
  expiresAt: time('expires_at')
    .default(sql`(CAST(unixepoch('subsec', '+1 hour') * 1000 AS INTEGER))`)
    .notNull(),
})

export const terve = sqliteTable('terve', {
  test: text().notNull(),
})

// views

export const compressorsView = sqliteView('compressors_view', {
  id: integer().notNull(),
  label: text().notNull(),
  model: text().notNull(),
  hours: integer().notNull(),
  meta: text(),
  location: text({ enum: locations.enumValues }).notNull(),
  changed: integer(),
  interval: integer(),
  changedAt: time('changed_at'),
  notes: text(),
}).existing()

export const fillsView = sqliteView('fills_view', {
  id: integer().notNull(),
  compressor: text().notNull(),
  compressorId: integer('compressor_id').notNull(),
  compressorHours: integer('compressor_hours').notNull(),
  model: text().notNull(),
  user: text().notNull(),
  userId: integer('user_id').notNull(),
  tank: text().notNull(),
  tankId: integer('tank_id').notNull(),
  volume: integer().notNull(),
  gas: text({ enum: gases.enumValues }).notNull(),
  gasmix: text(),
  pressure: integer(),
  notes: text(),
  startedAt: time('started_at').notNull(),
  endedAt: time('ended_at'),
  tankDeleted: bool('tank_deleted').notNull(),
}).existing()

export const fillslogView = sqliteView('fillslog_view', {
  id: integer().notNull(),
  userName: text('user_name').notNull(),
  tankName: text('tank_name').notNull(),
  pressure: integer().notNull(),
  gas: text({ enum: gases.enumValues }).notNull(),
  compId: integer('comp_id').notNull(),
  compName: text('comp_name').notNull(),
  compHours: integer('comp_hours').notNull(),
  time: time('time').notNull(),
  tankDeleted: bool('tank_deleted').notNull(),
}).existing()

export const filterExpiredView = sqliteView('filter_expired_view', {
  id: integer().notNull(),
  startedAt: time('started_at').notNull(),
  compressorId: integer('compressor_id').notNull(),
  compressor: text().notNull(),
  compressorHours: integer('compressor_hours').notNull(),
  filterDue: integer('filter_due').notNull(),
  hoursOver: integer('hours_over').notNull(),
  tank: text().notNull(),
  tankDeleted: bool('tank_deleted').notNull(),
  owner: text().notNull(),
  filledBy: text('filled_by').notNull(),
  gas: text({ enum: gases.enumValues }).notNull(),
  pressure: integer().notNull(),
}).existing()

export const inspectionsView = sqliteView('inspections_view', {
  id: integer().notNull(),
  owner: text().notNull(),
  label: text().notNull(),
  due: time('due').notNull(),
}).existing()

export const motdView = sqliteView('motd_view', {
  id: integer().notNull(),
  message: text().notNull(),
  audience: text({ enum: roles.enumValues }).notNull(),
  createdBy: integer('created_by').notNull(),
  validFrom: time('valid_from').notNull(),
  validUntil: time('valid_until').notNull(),
}).existing()

export const logbookView = sqliteView('logbook_view', {
  id: integer().notNull(),
  shipId: integer('ship_id').notNull(),
  ship: text().notNull(),
  skipper: text().notNull(),
  skipperId: integer('skipper_id').notNull(),
  date: time('date').notNull(),
  engineHours: integer('engine_hours').notNull(),
  fuelFilled: integer('fuel_filled'),
  fuelUsed: integer('fuel_used'),
  route: text().notNull(),
  issues: text(),
  fixedBy: text('fixed_by'),
  fixedAt: time('fixed_at'),
  fixNote: text('fix_note'),
  notes: text(),
}).existing()

export const maintenanceView = sqliteView('maintenance_view', {
  id: integer().notNull(),
  compressorId: integer('compressor_id').notNull(),
  kuplero: text().notNull(),
  kupleroId: integer('kuplero_id').notNull(),
  label: text().notNull(),
  model: text().notNull(),
  meta: text(),
  location: text({ enum: locations.enumValues }).notNull(),
  type: text({ enum: services.enumValues }).notNull(),
  hours: integer().notNull(),
  interval: integer().notNull(),
  notes: text(),
  time: time('time').notNull(),
}).existing()

export const photosView = sqliteView('photos_view', {
  id: integer().notNull(),
  logId: integer('log_id').notNull(),
  name: text().notNull(),
  width: integer().notNull(),
  height: integer().notNull(),
  thumbnail: text().notNull(),
}).existing()

export const registryView = sqliteView('registry_view', {
  id: integer().notNull(),
  owner: text().notNull(),
  ownerId: integer('owner_id').notNull(),
  label: text().notNull(),
  meta: text(),
  location: text({ enum: locations.enumValues }).notNull(),
  inspectionDue: time('inspection_due').notNull(),
  type: text({ enum: gases.enumValues }).notNull(),
  volume: integer().notNull(),
  pressureRated: integer('pressure_rated').notNull(),
  pressureFilled: integer('pressure_filled'),
  gasmix: text(),
  measuredAt: time('measured_at'),
  fillCount: integer('fill_count'),
  fillPressure: integer('fill_pressure'),
  fillGas: text('fill_gas', { enum: gases.enumValues }),
  fillNote: text('fill_note'),
  fillTime: time('fill_time'),
  updatedAt: time('updated_at').notNull(),
}).existing()

export const users = sqliteView('users', {
  id: integer().notNull(),
  name: text().notNull(),
  email: text().notNull(),
  activated: bool().notNull(),
  disabled: bool().notNull(),
  deleted: bool().notNull(),
  role: text({ enum: roles.enumValues }).notNull(),
  pwHash: text('pw_hash').notNull(),
  createdAt: time('created_at').notNull(),
  updatedAt: time('updated_at').notNull(),
  expiresAt: time('expires_at'),
}).existing()
