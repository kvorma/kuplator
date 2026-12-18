// App-wide value sets that have no DB enum: the list, its type, its guard and its converter in one place.
// The DB enums (gases, roles, ...) are in db/types.ts, their guards in db/validation.ts.
// This file must not import anything from the app: everything else may import it.

import { isString } from 'remeda'

export type Nullable<T> = {
  [K in keyof T]: T[K] | null
}
export type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T

// guard and converter for a list of strings: isX(value) narrows, toX(value) gives the value or undefined

export const createEnumGuard =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    isString(value) && values.includes(value as T)

export const createEnumConverter = <T extends string>(values: readonly [T, ...T[]]) => {
  const isValue = createEnumGuard(values)
  return (value: unknown): T | undefined => (isValue(value) ? value : undefined)
}

// user preferences (userprefs.modes, userprefs.dark / .light)

export const themes = ['light', 'dark', 'auto'] as const
export type Themes = (typeof themes)[number]
export const isThemes = createEnumGuard(themes)
export const toTheme = createEnumConverter(themes)

export const background = ['plain', 'default', 'url'] as const
export type Background = (typeof background)[number]
export const isBackground = createEnumGuard(background)
export const toBackground = createEnumConverter(background)

export type DataViews = 'card' | 'table'
export const toView = (s: unknown): DataViews => (s === 'table' ? 'table' : 'card')

// how far back the long lists go (fills, maintenance cards, compressor log): the last year (HistoryDays) or all
export type History = 'year' | 'all'
export const toHistory = (s: unknown): History => (s === 'all' ? 'all' : 'year')

// the color scheme of one session: 'auto' resolves to one of these
export type DarkLight = 'dark' | 'light'
export const toColorScheme = (s: unknown): DarkLight => (s === 'dark' ? 'dark' : 'light')

// tank picker of the fill form
export const tankPools = ['own', 'rental', 'all', 'guest'] as const
export type TankPools = (typeof tankPools)[number]
export const isTankPools = createEnumGuard(tankPools)

// the browser of a session (sessions.user_agent), parsed by getUA() in lib/utils.ts

export interface UserAgent {
  browser: string
  cpu: string
  device: string
  model: string
  os: string
  type: string
  version: string
}

export const emptyUA: UserAgent = {
  browser: 'undefined',
  cpu: 'undefined',
  device: 'undefined',
  model: 'undefined',
  os: 'undefined',
  type: 'undefined',
  version: 'undefined',
} as const
