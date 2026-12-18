import type { BunRequest } from 'bun'
import { eq, lt, ne } from 'drizzle-orm'
import Bowser from 'bowser'
import { Config, Secret } from '@/config'
import { kupleros, sessions, userprefs, users } from '@/db/schemas/schema'
import { getPreferencesById, getUserByEmail, updatePreferences, whiteOutUser } from '@/db/stores/user'
import { error, getError, Ok, ok, type Result, type Status } from '@/lib/error'
import { db, logger } from '@/main'
import { User } from '@/srvs/user'
import { getUA } from '@/lib/utils'
import { emptyPrefs, type SearchUser } from './types'
import { merge } from 'ts-deepmerge'
import { isString } from 'remeda'
import { sameEmail, sameName } from '@/lib/names'
import {
  PrefsVersion,
  type DeviceClass,
  type KupleroAll,
  type ModesInDb,
  type Roles,
  type SessionsInDb,
  type UserPrefsInDb,
} from '@/db/types'
import type { UserAgent } from '@/types'
import { Session } from './session'
import { contains } from '@/lib/names'

// authenticates user and manages sessions

const AuthErrors = {
  token: 'Authorization token missing',
  session: 'Session not found',
  expired: 'Session expired',
  revoked: 'Session revoked',
  disabled: 'Account disabled',
}

export class Auth {
  private sessions: Map<string, Session> // sessions in memory, by token
  private sessionUsers: Map<number, User> // one User per user id, shared by the user's sessions
  public users: ReadonlyMap<number, Readonly<KupleroAll>> // all non-deleted users from DB, replaced on reload
  public allUsers: readonly Readonly<SearchUser>[] = [] // id, name and email of the same users: admin search, name checks

  constructor() {
    this.sessions = new Map<string, Session>()
    this.sessionUsers = new Map<number, User>()
    this.users = new Map<number, KupleroAll>()
  }

  // called on server startup to restore sessions from db to memory.
  // using users-view which filters disabled/deleted accounts

  public async loadSessions() {
    await this.loadUserList()

    const rows = await db
      .select()
      .from(sessions)
      .innerJoin(userprefs, eq(sessions.userId, userprefs.userId))
      .innerJoin(users, eq(sessions.userId, users.id))

    let nres = 0
    const now = Date.now()
    for (const row of rows) {
      if (row.sessions.expiresAt.getTime() < now) continue
      nres++
      const user = await this.getOrCreateUser(row.users, row.userprefs)
      this.sessions.set(
        row.sessions.token,
        new Session({
          user,
          token: row.sessions.token,
          revoked: row.sessions.revoked,
          expiresAt: row.sessions.expiresAt.getTime(),
          seenAt: row.sessions.seenAt?.getTime() ?? 0,
          deviceClass: row.sessions.deviceInfo,
          userAgent: row.sessions.userAgent,
        })
      )
    }
    logger.info(`Restored ${nres} sessions (${this.sessionUsers.size} users)`)
  }

  // The User of a user id: the existing one, shared with the user's other sessions, or a new one.
  // An existing User gets the current account info. Its preferences are kept: all
  // preference writes go through it, so the copy in memory is current.

  private async getOrCreateUser(dbuser: KupleroAll, prefs?: UserPrefsInDb): Promise<User> {
    let user = this.sessionUsers.get(dbuser.id)
    if (user) {
      user.info = { ...dbuser }
    } else {
      user = new User(dbuser, await this.loadPreferencesAndUpgrade(dbuser.id, prefs))
      this.sessionUsers.set(dbuser.id, user)
    }
    return user
  }

  // Remove a session from memory, and its User when it was the user's last session

  private forgetSession(token: string) {
    const ses = this.sessions.get(token)
    if (!ses) return
    this.sessions.delete(token)
    const uid = ses.user.id
    if (!this.sessions.values().some((s) => s.user.id === uid)) this.sessionUsers.delete(uid)
  }

  // the browser reported its width (Session.setDeviceWidth): store the device class and user agent

  public async saveDeviceInfo(ses: Session, userAgent: UserAgent) {
    ses.dev.userAgent = userAgent
    ses.seenAt = Date.now()
    const todb: Partial<SessionsInDb> = { deviceInfo: ses.dev.class, userAgent, seenAt: new Date(ses.seenAt) }

    try {
      await db.update(sessions).set(todb).where(eq(sessions.token, ses.token))
      return Ok()
    } catch (err) {
      return error(err)
    }
  }
  // save and delete single session from db. Called from login / logout/ expiry

  private async saveSession(ses: Session) {
    const record: SessionsInDb = {
      revoked: ses.revoked,
      token: ses.token,
      userId: ses.user.id,
      deviceInfo: ses.dev.class,
      userAgent: ses.dev.userAgent,
      seenAt: new Date(ses.seenAt),
      expiresAt: new Date(ses.expiresAt),
    }
    await db.insert(sessions).values(record).onConflictDoUpdate({ target: sessions.token, set: record })
  }

  public async deleteSession(token: string) {
    try {
      await db.delete(sessions).where(eq(sessions.token, token))
      this.forgetSession(token)
      await this.loadUserList()
      return Ok()
    } catch (err) {
      return error(err)
    }
  }

  public async deleteSessionsById(uid: number) {
    try {
      await db.delete(sessions).where(eq(sessions.userId, uid))
      this.sessions.forEach((val, key, map) => {
        if (uid === val.user.id) map.delete(key)
      })
      this.sessionUsers.delete(uid)
      await this.loadUserList()
      return Ok()
    } catch (err) {
      return error(err)
    }
  }

  // load preferences from db (@login) or receive as parameter (@restore)
  // - if not found, return default values
  // - if found, upgrade version if needed and return
  // - on db failure, return default values so user can continue

  async loadPreferencesAndUpgrade(uid: number, preferences?: UserPrefsInDb): Promise<UserPrefsInDb> {
    let prefs: UserPrefsInDb | undefined
    try {
      prefs = preferences ? preferences : await getPreferencesById(uid)
      if (!prefs) {
        prefs = structuredClone(emptyPrefs)
        prefs.userId = uid
        prefs.version = PrefsVersion
        await updatePreferences(prefs)
      }
      if (prefs.version < PrefsVersion) {
        // version 5: modes.limit (fills shown: 100, or 1000 for "All") became modes.history
        const modes = prefs.modes as Partial<ModesInDb> & { limit?: number }
        if (modes.limit !== undefined) {
          modes.history = modes.limit > 100 ? 'all' : 'year'
          delete modes.limit
        }
        prefs = merge.withOptions({ allowUndefinedOverrides: false }, emptyPrefs, prefs, { version: PrefsVersion })
        logger.debug('upgrading preferences for user id', uid)
        await updatePreferences(prefs)
      }
      return prefs
    } catch (err) {
      getError(err)
      return structuredClone(emptyPrefs)
    }
  }

  // UserDB including disabled users - used by admin tools

  // A db error is logged and the old list is kept, so callers need no try/catch.

  public async loadUserList() {
    let u: KupleroAll[]
    try {
      u = await db.select().from(kupleros).where(ne(kupleros.deleted, true))
    } catch (err) {
      getError(err, 'loading user list')
      return
    }
    this.users = new Map(u.map((i) => [i.id, i])) // a new map: deleted users drop out
    logger.info(`Loaded ${u.length} Kupleros into memory`)

    this.allUsers = Array.from(this.users.values().map(({ id, name, email }) => ({ id, name, email })))
  }

  // Admin changed a user (name, email, role, disabled, activated): refresh the admin cache and
  // the user's live sessions. A disabled or deactivated user is logged out everywhere.

  public async refreshUser(uid: number) {
    await this.loadUserList()
    const dbuser = this.users.get(uid)
    if (!dbuser) return
    if (dbuser.disabled || !dbuser.activated) {
      await this.deleteSessionsById(uid)
      return
    }
    const user = this.sessionUsers.get(uid)
    if (user) user.info = { ...dbuser }
  }

  // Authenticate user and create the Session. The User is shared with the user's other sessions:
  // it is created (and preferences loaded) only if the user has no other session
  // Generate UUID token that will kept in secure cookie and identifies/authenticates
  // session

  public async login(
    username: string,
    passwd: string,
    deviceClass: DeviceClass,
    userAgentRaw: string | null,
    clientHints: Bowser.ClientHints | undefined,
    demoLogin: boolean
  ): Promise<Result<Session>> {
    let dbuser: KupleroAll | undefined
    try {
      dbuser = await getUserByEmail(username)
    } catch (err) {
      return error(err)
    }
    if (!dbuser) return error(401)

    if (demoLogin) {
      // read-only access comes from the role: without a password no other account will do
      if (dbuser.role !== 'demo') return error(403)
    } else {
      let passwdOk: boolean
      try {
        passwdOk = await this.verifyPassword(passwd, dbuser.pwHash ?? '--')
      } catch (err) {
        void getError(err)
        return error(401)
      }
      if (!passwdOk) return error(401)
    }

    if (!dbuser.activated || dbuser.disabled || dbuser.deleted) return error(403)

    const userAgent = getUA(userAgentRaw, clientHints)
    logger.trace('user-agent:', userAgent)
    const token = crypto.randomUUID()
    const seenAt = Date.now()
    const expiresAt = seenAt + Config.atokenExpiry * 1000
    const user = await this.getOrCreateUser(dbuser)
    await user.reloadCaches()

    const session = new Session({ user, token, expiresAt, seenAt, deviceClass, userAgent, revoked: false })
    try {
      await this.saveSession(session)
    } catch (err) {
      // a new User without sessions must not stay in the map
      if (!this.sessions.values().some((s) => s.user === user)) this.sessionUsers.delete(user.id)
      return error(err)
    }
    // the session exists only after it is stored in the db
    this.sessions.set(token, session)

    return ok(session)
  }

  // user initiated logout

  public async logout(token: string) {
    const ses = this.sessions.get(token)
    if (ses) {
      logger.info('Logout: ', ses.user.name)
      await this.deleteSession(ses.token)
    } else {
      logger.warn('Could not find session for token: ', token)
    }
  }

  // returns a Status: check .ok (deleteSessionsById also reloads the user list)

  public async deleteUser(uid: number): Promise<Status> {
    if (!this.users.has(uid)) return error(404)
    try {
      logger.info('soft deleting user id:', uid)
      await whiteOutUser(uid)
    } catch (err) {
      return error(err)
    }
    return this.deleteSessionsById(uid)
  }

  // expire tokens - called hourly from Bun.cron()

  public async expireTokens() {
    const now = Date.now()
    for (const [key, ses] of this.sessions.entries()) {
      if (now > ses.expiresAt) this.forgetSession(key)
    }

    const res = await db.delete(sessions).where(lt(sessions.expiresAt, new Date())).returning()
    logger.debug('expired user sessions:', res.length)
  }

  // other periodic cleanup routines

  public async hourly() {
    for (const [key, ses] of this.sessions.entries()) {
      if (ses.seenAt < Date.now() - 86400_000) {
        logger.info('expired idle session:', ses.user.name)
        await db.delete(sessions).where(eq(sessions.token, key))
        this.forgetSession(key)
      } else {
        ses.hourly()
      }
    }
    for (const user of this.sessionUsers.values()) await user.hourly()
    await this.loadUserList()
  }

  // Find user by checking cookie Keksi

  private authErr(msg: string): Result<Session, Error> {
    logger.debug('getUser:', msg)
    return { ok: false, error: new Error(msg), ts: 0 }
  }

  public getUserSession(req: BunRequest): Result<Session, Error> {
    const token = req.cookies?.get(Secret.sessionKeksi)
    if (!token) return this.authErr(AuthErrors.token)

    const session = this.sessions.get(token)

    if (!session) return this.authErr(AuthErrors.session)
    if (session.revoked) return this.authErr(AuthErrors.revoked)
    if (session.expiresAt < Date.now()) return this.authErr(AuthErrors.expired)
    if (session.user.isDisabled || !session.user.isActivated) return this.authErr(AuthErrors.disabled)

    session.seenAt = Date.now()
    return ok(session)
  }

  public getSessionsById(uid: number): Session[] {
    return uid === 0
      ? Array.from(this.sessions.values())
      : Array.from(this.sessions.values()).filter((val) => uid === val.user.id)
  }

  public getSessionsByEmail(name: string): Session[] {
    if (name === '') return Array.from(this.sessions.values())
    return Array.from(this.sessions.values()).filter((ses) => contains(ses.user.email, name))
  }

  private async verifyPassword(candidate: string, stored: string) {
    return Bun.password.verify(candidate, stored)
  }

  // name and email must not be used by another user (id: the user being edited, 0 for a new one)

  public isValidName(name: unknown, id: number): name is string {
    return isString(name) && !this.allUsers.some((k) => k.id !== id && sameName(k.name, name))
  }

  public isValidEmail(email: unknown, id: number): email is string {
    return isString(email) && !this.allUsers.some((k) => k.id !== id && sameEmail(k.email, email))
  }

  // Does user have permission to change record?

  public hasPermission(user: User, ownerId: number, level: Roles) {
    if (user.id === ownerId) return true
    if (level === 'kuplero' && !user.isDemo) return true
    if (level === 'staff' && user.isStaff) return true
    if (level === 'admin' && user.isAdmin) return true
    return false
  }

  public async hashPassword(pw: string) {
    return Bun.password.hash(pw)
  }

  public async newPassword(oldpw: string, newpw: string, oldHash: string): Promise<Result<string>> {
    try {
      return (await this.verifyPassword(oldpw, oldHash)) ? ok(await this.hashPassword(newpw)) : error(401)
    } catch (err) {
      return error(err)
    }
  }
}
