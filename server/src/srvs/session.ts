// Session object - every login (browser) has its own instance, which holds the per session state
// and is passed to the handlers. Session.user points to the User object, which is shared by all
// sessions of the same user (N:1): account info, preferences, caches and an ongoing fill.

import { HomePage, LargeDevicePages, MobilePages } from '@/htmx/config'
import { toDeviceClass } from '@/htmx/types'
import { logger } from '@/lib/logger'
import type { DeviceInfo, Ephemeral, FillingState, SessionData } from './types'
import { emptyDeviceInfo, emptyEphemeral } from './types'
import type { User } from './user'
import { toColorScheme, type Themes } from '@/types'

export class Session {
  public readonly user: User // not a copy - shared with the other sessions of the user
  public readonly token: string
  public expiresAt: number // ms, as Date.now()
  public seenAt: number // ms, last request
  public revoked: boolean
  public dev: DeviceInfo
  public motdSent = { demo: 0, kuplero: 0, staff: 0 } //  per session but persistent over reloads
  // deep copy: a shallow copy would share the nested objects (photos, kuplero) between all sessions
  public eph: Ephemeral = structuredClone(emptyEphemeral)

  constructor(sd: SessionData) {
    this.user = sd.user
    this.token = sd.token
    this.expiresAt = sd.expiresAt
    this.seenAt = sd.seenAt
    this.revoked = sd.revoked
    this.dev = {
      ...emptyDeviceInfo,
      class: sd.deviceClass,
      cs: toColorScheme(sd.user.prefs.modes.theme),
      userAgent: sd.userAgent,
    }
    this.motdSent.staff = this.user.prefs.misc.motdStaffId
    this.motdSent.kuplero = this.user.prefs.misc.motdKupleroId
  }

  // cleanup routine called from Bun.cron (Auth.hourly). User.hourly handles the shared data.
  // - remove stale pictures from logbook form after 1+ hour

  hourly() {
    const last = this.eph.photos.at(-1)
    if (last && last.ts < Date.now() - 3600_000) {
      logger.info('deleting stale photos from log form')
      this.eph.photos = []
    }
  }

  // called when user does full page reload - soft reset of state

  onReload() {
    this.eph = structuredClone(emptyEphemeral)
  }

  // the active background: the shared preferences for this session's color scheme

  get bg() {
    return this.user.prefs[this.dev.cs]
  }

  updateTheme(t: Themes) {
    this.dev.cs = toColorScheme(t)
  }

  //  called when client reports change - updates device class
  //  mobile: single column view, bottom bar, full screen modals
  //  tablet: dual view, bottom bar, floating modals
  //  large: dual view, side bar, floating modals

  setDeviceWidth(width: number) {
    this.dev.width = width
    const previous = this.dev.class
    this.dev.class = toDeviceClass(width) ?? 'mobile'
    logger.debug(`updated device width to ${width}, device class: ${this.dev.class}`)
    return previous !== this.dev.class
  }
  get isMobile() {
    return this.dev.class === 'mobile'
  }
  get isLarge() {
    return this.dev.class === 'large'
  }
  get pages() {
    return this.isMobile ? MobilePages : LargeDevicePages
  }
  get homePage() {
    return HomePage
  }
  get fillState() {
    logger.debug('Filling state is', this.user.pers.filling.state)
    return this.user.pers.filling.state
  }
  set fillState(state: FillingState) {
    logger.debug('Changing fill state from', this.user.pers.filling.state, 'to', state)
    this.user.pers.filling.state = state
  }
}
