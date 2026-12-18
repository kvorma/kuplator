import type { MotdInDb, Roles } from '@/db/types'
import { motdInsertZchema, motdViewZchema } from '@/db/validation'
import { error, Ok, type Status } from '@/lib/error'
import { db, logger } from '@/main'
import type { Session } from './session'
import { motd, motdView } from '@/db/schemas/schema'
import { Cached } from './cache'
import { eq } from 'drizzle-orm'

// Message of the day. The audiences are roles: 'staff' (admin and staff), 'kuplero' (all members, staff included)
// and 'demo'; rows for other roles are ignored. Each audience shows its newest message that is valid now.
// Seen = the highest id sent, kept in userprefs.misc (one per audience). The demo user is shared by all visitors
// and its prefs are not stored, so the demo message is sent once per session instead (ses.motdSent in hxGet.ts).
// The texts are plain text: the snackbar sets them with textContent (html/snackbar.tsx).

export class Motd {
  // motd_view: the rows not expired at the last reload, newest first. Validity is checked again when sending,
  // as the cache is reloaded only hourly (main.hourly) and after a write.
  private cache = new Cached('motd', (n) => db.select().from(motdView).limit(n), motdViewZchema)

  public reload() {
    return this.cache.load(10)
  }

  get all() {
    return this.cache.list
  }

  private current(audience: Extract<Roles, 'staff' | 'kuplero' | 'demo'>, now: number) {
    return this.cache.list.find((m) => m.audience === audience && isBetween(now, m.validFrom, m.validUntil))
  }

  // The messages to send to this user now; they are marked sent. Only called with the page content (op=tab).

  public async get(ses: Session): Promise<string[]> {
    const user = ses.user
    const now = Date.now()
    if (user.isDemo) {
      const demo = this.current('demo', now)
      if (demo && demo.id > ses.motdSent.demo) {
        ses.motdSent.demo = demo.id
        return [demo.message]
      } else {
        return []
      }
    }
    const res: string[] = []

    const staff = user.isStaff ? this.current('staff', now) : undefined
    if (staff && staff.id > ses.motdSent.staff) {
      ses.motdSent.staff = staff.id
      res.push(staff.message)
    }
    const kuplero = user.isKuplero ? this.current('kuplero', now) : undefined
    if (kuplero && kuplero.id > ses.motdSent.kuplero) {
      ses.motdSent.kuplero = kuplero.id
      res.push(kuplero.message)
    }

    return res
  }

  public async new(newMotd: MotdInDb): Promise<Status> {
    try {
      await db.insert(motd).values(motdInsertZchema.parse(newMotd))
    } catch (err) {
      return error(err)
    }
    await this.reload()
    return Ok()
  }

  public async del(motdId: number, userId: number) {
    try {
      await db.update(motd).set({ deletedBy: userId }).where(eq(motd.id, motdId))
    } catch (err) {
      return error(err)
    }
    await this.reload()
    return Ok()
  }

  // The user tapped the message away: store the sent ids as seen (userprefs.misc). A message hidden by the timer
  // is not stored, so it shows again in the user's next session. The demo user was marked when sent.

  public async markSeen(ses: Session) {
    if (ses.user.isDemo) return
    // never lower a stored id: another session of the user may have stored a newer one since this one started
    const stored = ses.user.prefs.misc
    const seen = {
      motdStaffId: Math.max(ses.motdSent.staff, stored.motdStaffId),
      motdKupleroId: Math.max(ses.motdSent.kuplero, stored.motdKupleroId),
    }
    logger.debug('motd.seen:', seen)
    const status = await ses.user.setPreferences({ misc: seen })
    if (!status.ok) logger.warn('motd: could not store the seen ids of user', ses.user.id)
  }
}

const isBetween = (now: number, from: Date, to: Date) => from.getTime() <= now && now < to.getTime()
