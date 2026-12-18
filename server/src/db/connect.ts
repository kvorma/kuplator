import { Database } from 'bun:sqlite'
import { drizzle } from 'drizzle-orm/bun-sqlite'
import { dbFile } from '@/config'
import { relations } from '@/db/schemas/relations'
import { logger } from '@/lib/logger'

// One connection to the SQLite file for the whole app; raw SQL uses it as db.$client. The file must exist
// (sql/sqlite/ creates it): a wrong path is an error, not a new empty database.

export function connectDb() {
  logger.info('Opening db', dbFile)
  const client = new Database(dbFile, { readwrite: true, create: false, strict: true })
  // per connection, not stored in the file. busy_timeout: wait for another process's write (a CLI, the e2e
  // tests) instead of failing at once
  client.run('PRAGMA foreign_keys = ON')
  client.run('PRAGMA busy_timeout = 5000')
  return drizzle({
    client,
    relations,
    logger: process.env.DBLOG !== undefined,
  })
}
