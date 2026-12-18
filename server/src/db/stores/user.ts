// DB interface to users table

import { eq } from 'drizzle-orm'
import { kupleros, userprefs } from '@/db/schemas/schema'
import { type KupleroIns, type Kuplero, type Roles } from '@/db/types'
import { db, logger } from '@/main'
import type { UserPrefsInDb } from '@/db/types'

export const setUserActivatedTo = async (id: number, activated: boolean) => {
  logger.info('activating user id', id)
  return db.update(kupleros).set({ activated }).where(eq(kupleros.id, id))
}

export const whiteOutUser = async (id: number) => {
  return db
    .update(kupleros)
    .set({
      name: `##${String(id)}##`,
      email: `##${String(id)}##@gone`,
      activated: false,
      disabled: true,
      deleted: true,
      role: 'nobody',
      pwHash: `##${String(id)}##`,
    })
    .where(eq(kupleros.id, id))
}

export const addUser = async (user: KupleroIns) => {
  return db.insert(kupleros).values(user).returning()
}

export const deleteUser = async (id: number) => {
  return db.delete(kupleros).where(eq(kupleros.id, id))
}

export const getUserRole = async (userId: number): Promise<Roles> => {
  const res = await db.query.users.findFirst({
    columns: { role: true },
    where: { id: userId },
  })
  return res === undefined ? 'nobody' : res.role
}

export const updateUser = async (id: number, updates: Partial<Kuplero>) => {
  return db.update(kupleros).set(updates).where(eq(kupleros.id, id))
}

export const getUserByEmail = async (email: string) => {
  return db.query.users.findFirst({ where: { email } })
}

export const getUserById = async (id: number) => {
  return db.query.users.findFirst({ where: { id } })
}

export const getPreferencesById = async (userId: number) => {
  return db.query.userprefs.findFirst({ where: { userId } })
}

export const updatePreferences = async (prefs: UserPrefsInDb) => {
  return db.insert(userprefs).values(prefs).onConflictDoUpdate({ target: userprefs.userId, set: prefs })
}
