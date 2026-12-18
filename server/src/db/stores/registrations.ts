import { eq } from 'drizzle-orm'
import { Config } from '@/config'
import { validations } from '@/db/schemas/schema'
import { db } from '@/main'

// Email links (signup confirmation, password reset) live for Config.linkExpiry seconds.
// The pages tell the same time to the user with linkLifeText().

export const linkExpiresAt = () => new Date(Date.now() + Config.linkExpiry * 1000)

export const linkLifeText = () => {
  const minutes = Math.round(Config.linkExpiry / 60)
  if (minutes === 60) return 'one hour'
  return minutes % 60 === 0 ? `${minutes / 60} hours` : `${minutes} minutes`
}

export const setRegTime = async (secret: string, userId: number) => {
  return db.insert(validations).values({ secret, userId, expiresAt: linkExpiresAt() })
}

export const getRegTime = async (secret: string) => {
  return db.query.validations.findFirst({ where: { secret } })
}

export const delRegTime = async (secret: string) => {
  return db.delete(validations).where(eq(validations.secret, secret))
}
