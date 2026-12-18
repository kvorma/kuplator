import type { BackgroundInDb, DeviceClass, Kuplero, MiscInDb, UserPrefsInDb } from '@/db/types'
import { emptyUA, type DarkLight, type TankPools, type UserAgent } from '@/types'
import type { User } from './user'

export type PhotoSave = { name: string; width: number; height: number; image: Blob; thumb: string; ts: number }

// per session UI state, cleared on full page reload (Session.eph). All tabs of one login share it: only defaults
// (the selection a page or form opens with) and drafts, never which record a request edits (that comes with the
// request: the id in the url, the header select with hx-include)
// oxfmt-ignore
export type Ephemeral = {
  selectedTankId: number              // tank page and dialogs
  selectedCompId: number              // compressor page and dialogs
  selectedShip: number                // logs page
  selectedIssues: string              // logs page
  searchMode: TankPools               // tank search dialog - search domain
  kuplero: Kuplero                    // adduser - while filling form
  photos: PhotoSave[]                 // holds photos until submitted to db
}

export const emptyKuplero: Kuplero = {
  id: 0,
  name: '',
  email: '',
  activated: true,
  disabled: false,
  deleted: false,
  role: 'kuplero',
  pwHash: '',
} as const

export const emptyEphemeral: Ephemeral = {
  selectedTankId: 0,
  selectedCompId: 1001,
  selectedShip: 1001,
  selectedIssues: 'Open',
  searchMode: 'own',
  kuplero: emptyKuplero,
  photos: [],
}

// per user state shared by all sessions of the user (User.pers), kept over page reloads

// only the timer is kept here: which way the tank picker was opened travels in its requests (?mode=)
export type FillingState = 'idle' | 'filling'

export const emptyFilling = { state: 'idle' as FillingState, start: 0, tankId: 0 }

export const emptyPersistent = {
  filling: emptyFilling, //  an ongoing fill shows in every session of the user
}
export type Persistent = typeof emptyPersistent

// These are default values for user logging in first time

export const emptyModes = { theme: 'auto', view: 'card', history: 'year' } as const
export const emptyBackground: BackgroundInDb = { mode: 'default', url: '', blur: 16, alpha: 5 } as const
export const emptyMisc: MiscInDb = { motdStaffId: 0, motdKupleroId: 0 }
// DB structure, also kept in memory as is

export const emptyPrefs: UserPrefsInDb = {
  userId: 0,
  version: 0,
  modes: { ...emptyModes },
  dark: { ...emptyBackground },
  light: { ...emptyBackground },
  misc: { ...emptyMisc },
}

// these are per session: the color scheme is per session as each device may have
// different system settings in auto mode. The background comes from the shared prefs (Session.bg)

export interface DeviceInfo {
  class: DeviceClass
  width: number
  cs: DarkLight
  userAgent: UserAgent
}

// Worst case defaults. Login should be able to sniff the real device info

export const emptyDeviceInfo: DeviceInfo = {
  class: 'mobile',
  width: 360,
  cs: 'light',
  userAgent: { ...emptyUA },
} as const

// User data structures

// Session data structures

export type SessionData = {
  user: User
  token: string
  expiresAt: number // ms, as Date.now()
  seenAt: number // ms
  revoked: boolean
  deviceClass: DeviceClass
  userAgent: UserAgent
}

export type SearchUser = { id: number; name: string; email: string }
