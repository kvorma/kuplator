// bun run check:views [db file]: checks the Drizzle views (src/db/schemas/schema.ts) against the database, after a
// change to a view or a table. Without a file it makes a seeded one (../sql/sqlite/create_db.sh) in a temp folder,
// so the check sees realistic data. Exit code 1 if something is found:
//
//   1. a column that is only in the database view, or only in the Drizzle view
//   2. a .notNull() column that is NULL in some row of the data
//
// SQLite does not tell whether a view column can be NULL, so the .notNull() flags are written by hand, and a wrong
// one makes the Zod check of a cache load fail: the list stops updating (srvs/cache.ts). 2 only finds what the data
// shows: a column from the optional side of a LEFT JOIN can be NULL even when no row here is.

import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { is } from 'drizzle-orm'
import { getViewConfig, SQLiteView } from 'drizzle-orm/sqlite-core'
import * as schema from '../src/db/schemas/schema'

let file = process.argv[2]
const temp = file ? undefined : mkdtempSync(join(tmpdir(), 'check-views-'))
if (temp) {
  file = join(temp, 'check.db')
  const made = Bun.spawnSync(['../sql/sqlite/create_db.sh', file], { stdout: 'ignore', stderr: 'inherit' })
  if (made.exitCode !== 0) process.exit(1)
}

const db = new Database(file!, { readonly: true, strict: true })
const errors: string[] = []
let views = 0
let columns = 0

for (const view of Object.values(schema).filter((x) => is(x, SQLiteView))) {
  const { name, selectedFields } = getViewConfig(view)
  views++
  const inDb = new Set((db.query(`PRAGMA table_info(${name})`).all() as { name: string }[]).map((c) => c.name))
  if (inDb.size === 0) {
    errors.push(`${name}: no such view in the database`)
    continue
  }
  const inDrizzle = new Set<string>()
  for (const field of Object.values(selectedFields)) {
    const col = field as { name: string; notNull: boolean }
    inDrizzle.add(col.name)
    columns++
    if (!inDb.has(col.name)) errors.push(`${name}.${col.name}: only in the Drizzle view`)
    else if (col.notNull) {
      const { n } = db.query(`SELECT count(*) AS n FROM ${name} WHERE "${col.name}" IS NULL`).get() as { n: number }
      if (n > 0) errors.push(`${name}.${col.name}: .notNull(), but NULL in ${n} rows`)
    }
  }
  for (const c of inDb) if (!inDrizzle.has(c)) errors.push(`${name}.${c}: only in the database view`)
}

db.close()
if (temp) rmSync(temp, { recursive: true })
console.log(`${views} views, ${columns} columns checked`)
for (const e of errors) console.log('  ' + e)
process.exit(errors.length ? 1 : 0)
