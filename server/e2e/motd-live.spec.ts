import { type Browser, expect, test } from '@playwright/test'
import {
  fillMotd,
  gotoPage,
  login,
  motdBar,
  nextTabTrigger,
  postFromPage,
  uniqueName,
  users,
  waitDialogGone,
  watchMessage,
} from './helpers'
import { needDb, sql } from './mail'

// A message of the day that shows. Runs in its own project (motd-live in playwright.config.ts), after the
// three device projects: a live message would pop up over the other tests. Staff only, so members never get it,
// and cancelled at the end.
//
// The rules (src/srvs/motd.ts): a message is sent once per session, with the page content (op=tab). It is
// stored as seen (userprefs.misc) only when tapped away, so a new session gets it again until then.

needDb()

async function newSession(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage()
  const trigger = nextTabTrigger(page)
  await login(page, email)
  return { page, trigger: await trigger }
}

test('motd: a staff message shows once per session until tapped away, and never to members', async ({ browser }) => {
  const id = uniqueName()
  const text = `${id} – hyvää päivää` // non-ASCII: the header carries it as \u escapes
  const a = await newSession(browser, users.admin)
  await fillMotd(a.page, text, { staff: true }) // valid from now
  const messageShown = await watchMessage(a.page)
  await a.page.locator('#modal button[type=submit]').click()
  await messageShown()
  await waitDialogGone(a.page)
  const [row] = await sql('SELECT id FROM motd WHERE message = ?', [text])
  expect(row, 'the message is stored').toBeDefined()

  try {
    // session A: with the next page content, then not again in the same session
    let trigger = nextTabTrigger(a.page)
    await gotoPage(a.page, '/tanks')
    expect(await trigger).toContain(id)
    await expect(motdBar(a.page)).toContainText(text)
    trigger = nextTabTrigger(a.page)
    await gotoPage(a.page, '/stats')
    expect(await trigger).not.toContain(id)

    // session B: A did not tap it, so a new session gets it; B taps it away, which stores it as seen
    const b = await newSession(browser, users.admin)
    expect(b.trigger).toContain(id)
    await expect(motdBar(b.page)).toContainText(text)
    const seen = b.page.waitForResponse((r) => r.url().includes('browser?op=motd'))
    await motdBar(b.page).click()
    expect((await seen).ok()).toBe(true)
    await expect(motdBar(b.page)).toBeHidden()

    // session C: seen, not sent
    const c = await newSession(browser, users.admin)
    expect(c.trigger).not.toContain(id)

    // a member: not in the audience
    const m = await newSession(browser, users.kuplero)
    expect(m.trigger).not.toContain(id)
  } finally {
    // through the app, so its cache drops the message too
    expect(await postFromPage(a.page, `/htmx/auth/staff?op=delmotd&id=${row.id}`)).toBe(200)
  }
})
