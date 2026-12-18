import { execFileSync } from 'node:child_process'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { expect, test } from '@playwright/test'

// Mail in the e2e tests: the app sends to Mailpit (see playwright.config.ts), the tests read it from its API.
//
// A run against a VM site (E2E_URL) skips the tests that read the DB or the mails, unless E2E_FULL=1 says the
// Mailpit tunnel is up and the site sends to its Mailpit (README, "Against a VM site"): then the DB is read over ssh
// (E2E_DB_SSH) and Mailpit at the same local port as here. Never the local DB or the local Mailpit.

export const remote = !!process.env.E2E_URL
const full = !remote || process.env.E2E_FULL === '1'
// the run's own database (playwright.config.ts), or `host:/path/to/db` of the site's database
const dbFile = !remote ? process.env.E2E_DB_FILE : undefined
const dbSsh = remote && full ? process.env.E2E_DB_SSH : undefined

// at the top of a spec, or in a describe: skip its tests when the run cannot reach the DB / the mails
export const needDb = () => test.skip(!dbFile && !dbSsh, 'against E2E_URL only with E2E_FULL=1 and E2E_DB_SSH (README)')
export const needMail = () => test.skip(!full, 'against E2E_URL only with E2E_FULL=1 (README)')

const api = 'http://127.0.0.1:8025/api/v1'

type Summary = { ID: string; Created: string; To: { Address: string }[]; Subject: string }

// The newest mail to an address, waiting for it to arrive. Returns its subject and the link it carries.
export async function waitForMail(to: string, timeout = 10_000) {
  let found: Summary | undefined
  await expect
    .poll(
      async () => {
        const res = await fetch(`${api}/search?query=${encodeURIComponent(`to:"${to}"`)}`)
        const { messages } = (await res.json()) as { messages: Summary[] }
        found = messages[0] // newest first
        return !!found
      },
      { message: `mail to ${to}`, timeout }
    )
    .toBe(true)
  const msg = (await (await fetch(`${api}/message/${found!.ID}`)).json()) as { Subject: string; Text: string }
  const link = msg.Text.match(/https?:\/\/\S+\/htmx\/deep\/[0-9a-f-]+\?op=\w+/)?.[0]
  expect(link, `a link in the mail to ${to}`).toBeTruthy()
  // the link names the configured service url: follow its path on the server under test
  const url = new URL(link!)
  return { subject: msg.Subject, path: url.pathname + url.search }
}

// How many mails an address has got (for "no mail was sent")
export async function mailCount(to: string) {
  const res = await fetch(`${api}/search?query=${encodeURIComponent(`to:"${to}"`)}`)
  return ((await res.json()) as { messages_count: number }).messages_count
}

// Direct DB access for what a test cannot wait for, like an expired link. Parameters are `?`. The run's database
// file, or against a VM site the sqlite3 command over ssh (E2E_DB_SSH), with the parameters written into the query
// as SQL literals. The rows are `any`: each spec knows the columns of its own query. A spec that uses it calls
// needDb() first.
export async function sql(query: string, params: unknown[] = []): Promise<any[]> {
  if (dbFile) {
    const db = new DatabaseSync(dbFile, { timeout: 5000 })
    try {
      return db.prepare(query).all(...(params as SQLInputValue[]))
    } finally {
      db.close()
    }
  }
  if (!dbSsh) throw new Error('no DB for this run: call needDb() in the spec')
  const [host, path] = [dbSsh.slice(0, dbSsh.indexOf(':')), dbSsh.slice(dbSsh.indexOf(':') + 1)]
  const literal = (v: unknown) => (typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : String(v))
  let i = 0
  const text = query.replace(/\?/g, () => literal(params[i++]))
  const out = execFileSync('ssh', [host, `sqlite3 -json -cmd '.timeout 5000' '${path}'`], {
    input: text + ';',
    encoding: 'utf8',
  })
  return out.trim() ? JSON.parse(out) : []
}

// A new address and name for each test: the projects run at the same time
export function newUser() {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { name: `e2e ${id}`, email: `e2e-${id}@tes.ti`, password: `pw-${id}-Kupla9` }
}
