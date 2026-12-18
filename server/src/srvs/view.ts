// Reads of one database view (or table), for the shared ones (Views in srvs/views.ts), a user's fills (User in
// srvs/user.ts) and the messages of the day (srvs/motd.ts).
//
// Nothing is cached: SQLite runs in this process and bun:sqlite is synchronous, so a component can read in the
// middle of rendering, and always sees the latest write. Every .list and .byId() is a query: read a list once
// per page, and don't call .byId() per row of a list (join the column into the view instead).

import { eq, type SQL } from 'drizzle-orm'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'
import type { ZodType } from 'zod'

export class View<T extends { id: number }> {
  // select: the query, run with .all(). schema: Zod check of the rows (db/validation.ts). A row that does not fit
  // throws: the dispatchers (hxGet, hxPost) log it and answer with an error snackbar.
  constructor(
    private readonly id: SQLiteColumn,
    private readonly select: (where: SQL | undefined, limit: number) => unknown[],
    private readonly schema: ZodType<T[]>,
    private readonly limit: number
  ) {}

  // the first <limit> rows in the order of the view, mostly newest first
  get list(): T[] {
    return this.where(undefined)
  }
  where(condition: SQL | undefined): T[] {
    return this.schema.parse(this.select(condition, this.limit))
  }
  byId(id: number): T | undefined {
    return this.where(eq(this.id, id))[0]
  }
}
