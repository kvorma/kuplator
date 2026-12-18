import { eq } from 'drizzle-orm'
import { merge } from 'ts-deepmerge'
import { fillsView } from '@/db/schemas/schema'
import { updatePreferences, updateUser } from '@/db/stores/user'
import type { FillsView, Kuplero, KupleroAll, UserPrefsInDb } from '@/db/types'
import { fillsViewZchema } from '@/db/validation'
import type { SelectItem } from '@/htmx/types'
import { error, Ok, type Status } from '@/lib/error'
import { db, logger, views } from '@/main'
import { Cached } from './cache'
import type { Persistent } from './types'
import { emptyFilling, emptyPersistent, emptyPrefs } from './types'
import { HistoryDays, ListItemsMax } from '@/htmx/config'
import { PrefsVersion } from '@/db/types'
import type { DeepPartial } from '@/types'

// The data of one user: account info, preferences and the user's fills (cached here, see cache.ts).
// The user's tanks come from the shared registry cache (views.registry). Auth keeps one instance per
// user id, shared by all sessions of that user, so a write in one session shows in the others.
// Per session state is in Session (session.ts).

export class User {
  // replaced as a whole on change (setUserInfo, setPreferences, Auth.refreshUser), never changed in place
  public info: Readonly<KupleroAll>
  public prefs: Readonly<UserPrefsInDb>
  // deep copy: a shallow copy would share the nested filling object between all users
  public pers: Persistent = structuredClone(emptyPersistent)
  private readonly fills: Cached<FillsView>

  constructor(login: KupleroAll, prefs: UserPrefsInDb) {
    this.info = { ...login }
    this.prefs = structuredClone(prefs)
    const id = login.id
    this.fills = new Cached(
      `fills of ${id}`,
      (n) => db.select().from(fillsView).where(eq(fillsView.userId, id)).limit(n),
      fillsViewZchema
    )
  }

  // cleanup routine called from Bun.cron (Auth.hourly), once per user
  // - reset filling status after 1+ hour
  // - reload the fills (the shared caches are reloaded by main.hourly)

  async hourly() {
    const f = this.pers.filling
    if (f.state !== 'idle' && f.start < Date.now() - 3600_000) {
      logger.info('clearing pending filling status for user', this.name)
      this.pers.filling = structuredClone(emptyFilling)
    }
    // demo user: its settings are not stored (setPreferences), and all demo sessions share them, so they go back
    // to the defaults every hour. May surprise a visitor who is online at that moment.
    if (this.isDemo) this.prefs = { ...structuredClone(emptyPrefs), userId: this.id, version: PrefsVersion }

    await this.fills.load(ListItemsMax)
  }

  // user id, name, email, privileges, preferences

  get id() {
    return this.info.id
  }
  get name() {
    return this.info.name
  }
  get email() {
    return this.info.email
  }
  get pwHash() {
    return this.info.pwHash
  }
  get isAdmin() {
    return this.info.role === 'admin'
  }
  get isStaff() {
    return this.info.role === 'staff' || this.isAdmin
  }
  get isKuplero() {
    return this.info.role === 'kuplero' || this.isStaff
  }
  // read-only: may look at everything but change nothing (viewPosts in htmx/ctrl/hxPost.ts)
  get isDemo() {
    return this.info.role === 'demo'
  }
  get isActivated() {
    return this.info.activated
  }
  get isDisabled() {
    return this.info.disabled
  }

  // update preferences in memory and db. The sessions read the background through
  // Session.bg, so the change shows in all of them.
  // returns a Status: memory is updated only when the db write succeeded

  async setPreferences(updates: DeepPartial<UserPrefsInDb>): Promise<Status> {
    const merged = merge.withOptions({ allowUndefinedOverrides: false }, this.prefs, updates) as UserPrefsInDb
    merged.version = PrefsVersion
    if (!this.isDemo) {
      try {
        await updatePreferences(merged)
      } catch (err) {
        return error(err)
      }
    }
    this.prefs = merged
    return Ok()
  }

  async setUserInfo(updates: Partial<Kuplero>) {
    // db first: a failed write must not change the user
    try {
      await updateUser(this.info.id, updates)
    } catch (err) {
      return error(err)
    }
    this.info = { ...this.info, ...updates }
    return Ok()
  }

  // reload after a write: the user's fills and the shared registry (own tanks, latest fills of tanks).
  // in-memory updates would be complex as updates are on the tables and selects through a view

  public async reloadCaches() {
    await Promise.all([this.fills.load(ListItemsMax), views.reload('registry')])
  }

  // This just makes sure the fills are loaded after a server restart. In GET path only
  // the page handler can await for caches to fill, rendering is sync

  public async preloadCaches() {
    if (!this.fills.loaded) await this.fills.load(ListItemsMax)
  }

  // the rows of a list (newest first) that fall in the history the user shows (prefs.modes.history):
  // the last HistoryDays days, or all. For the long lists: fills, maintenance cards, compressor log

  public recent<T>(rows: readonly T[], time: (row: T) => Date): readonly T[] {
    if (this.prefs.modes.history === 'all') return rows
    const start = Date.now() - HistoryDays * 86_400_000
    return rows.filter((r) => time(r).getTime() >= start)
  }

  // helpers to access data:
  // *Names - list of names+id for selects / radios
  // *List - full data (the cache itself, readonly: see cache.ts)

  public getTankById(id: number) {
    const tank = views.registry.byId(id)
    return tank?.ownerId === this.id ? tank : undefined
  }
  public get tankList() {
    return views.tanksOf(this.id)
  }
  public get tankNames(): SelectItem[] {
    return this.tankList.map((t) => ({ name: t.label, id: t.id }))
  }
  public getFillById(id: number) {
    return this.fills.byId(id)
  }
  // the fills shown (recent()); getFillById finds any cached fill
  public get fillsList() {
    return this.recent(this.fills.list, (f) => f.startedAt)
  }
}
