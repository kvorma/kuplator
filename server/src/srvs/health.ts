import { terve } from '@/db/schemas/schema'
import { getError } from '@/lib/error'
import { db } from '@/main'

// simple e2e check: called from /terve -handler and
// returns 42 if database write/read/delete succees
// (killing process in between may left old record
// for findFirst to get and report once wrong)

export async function dbHealthCheck() {
  const test = String(Date.now())
  try {
    await db.insert(terve).values({ test })
    const res = await db.query.terve.findFirst({})
    await db.delete(terve)
    if (res?.test === test) {
      return '42'
    } else {
      return 'received bad data from database'
    }
  } catch (err) {
    return getError(err).message
  }
}
