// One cached database view: the rows of a query, kept in memory and reloaded after writes.
// Used for the shared caches (Views in srvs/views.ts) and the per user fills (User in srvs/user.ts).

import { Mutex } from 'async-mutex'
import { prettifyError, type ZodType } from 'zod'
import { getError } from '@/lib/error'
import { logger } from '@/lib/logger'

export class Cached<T extends { id: number }> {
  private rows: T[] = []
  private ts = 0 // start time of the last successful query, 0 = never loaded
  private readonly mutex = new Mutex()

  // query: the select, given the row limit. schema: Zod check of the rows (db/validation.ts)
  constructor(
    readonly name: string,
    private readonly query: (limit: number) => PromiseLike<unknown>,
    private readonly schema: ZodType<T[]>
  ) {}

  // The list and rows are the cache itself, shared by all readers: they are typed readonly so that
  // an in-place change (.sort(), .reverse(), row.x = ...) does not compile. Use .toSorted() /
  // .filter() / a spread copy instead.

  get list(): readonly Readonly<T>[] {
    return this.rows
  }
  get loaded() {
    return this.ts > 0
  }
  byId(id: number): Readonly<T> | undefined {
    return this.rows.find((r) => r.id === id)
  }

  // Load up to <limit> rows. DB views generally sort by date descending.
  //
  // Callers queue on the mutex. A caller is skipped only if another load started after it
  // asked: that load has already read everything this caller wanted to see (its own write).
  // If the query or the Zod parse fails, the error is logged and the old rows are kept.

  async load(limit: number): Promise<void> {
    const requested = Date.now()
    await this.mutex.runExclusive(async () => {
      if (this.ts > requested) {
        logger.trace('load: a newer load already ran, using it for', this.name)
        return
      }
      const started = Date.now()
      let rows: unknown
      try {
        rows = await this.query(limit)
      } catch (err) {
        getError(err, `database ${this.name}`)
        return
      }
      const parsed = this.schema.safeParse(rows)
      if (parsed.success) {
        this.rows = parsed.data
      } else {
        logger.error(`Data validation failed for ${this.name}`, prettifyError(parsed.error))
      }
      this.ts = started
      logger.debug('load: updated data cache for', this.name)
    })
  }
}
