// *** types inferred from DB schema

import {
  motd,
  type compressorsView,
  type devices,
  type fillslogView,
  type fillsView,
  type filterExpiredView,
  type fleet,
  type gases,
  type inspectionsView,
  type kupleros,
  type locations,
  type logbookView,
  type maintenanceView,
  type motdView,
  type photosView,
  type registryView,
  type roles,
  type services,
  type sessions,
  type userprefs,
} from '@/db/schemas/schema'
import type { Background, DataViews, History, Themes } from '@/types'

// User role, enforced by db engine
export type Roles = (typeof roles.enumValues)[number]
export type Gases = (typeof gases.enumValues)[number]
export type Services = (typeof services.enumValues)[number]
export type Locations = (typeof locations.enumValues)[number]
export type DeviceClass = (typeof devices.enumValues)[number]

export type CompressorsView = typeof compressorsView.$inferSelect
export type FillslogView = typeof fillslogView.$inferSelect
export type FillsView = typeof fillsView.$inferSelect
export type FilterExpiredView = typeof filterExpiredView.$inferSelect
export type Fleet = typeof fleet.$inferSelect
export type InspectionsView = typeof inspectionsView.$inferSelect
export type KupleroAll = typeof kupleros.$inferSelect
export type KupleroIns = typeof kupleros.$inferInsert
export type LogbookView = typeof logbookView.$inferSelect
export type MaintenanceView = typeof maintenanceView.$inferSelect
export type MotdInDb = typeof motd.$inferInsert
export type MotdView = typeof motdView.$inferSelect
export type PhotosView = typeof photosView.$inferSelect
export type RegistryView = typeof registryView.$inferSelect
export type SessionsInDb = typeof sessions.$inferInsert
export type UserPrefsInDb = typeof userprefs.$inferInsert

export type Kuplero = Pick<
  KupleroAll,
  'id' | 'name' | 'email' | 'disabled' | 'activated' | 'deleted' | 'role' | 'pwHash'
>

// JSON columns of userprefs (schema.ts types them with these). A new field: increase PrefsVersion, and the old
// data is merged with the defaults (emptyPrefs in srvs/types.ts) on load. A changed field needs a conversion.

export const PrefsVersion = 5

// selected theme, card/table view and how far back the long lists go (to save bandwidth and rendering).
// Version 5: history replaced limit (the number of fills shown, 100 or 1000), see loadPreferencesAndUpgrade

export interface ModesInDb {
  theme: Themes
  view: DataViews
  history: History
}
export interface BackgroundInDb {
  mode: Background
  url: string | null
  blur: number
  alpha: number
}

export interface MiscInDb {
  motdKupleroId: number // latest kuplero level motd user has seen
  motdStaffId: number // latest staff level
}
