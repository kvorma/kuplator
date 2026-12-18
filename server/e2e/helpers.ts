import { expect, type Locator, type Page, test } from '@playwright/test'

// Seed users of the dev DB. The passwords come from the env (../sites/.env.common), never from the tests:
// DEMO_PW for the demo user, E2E_PW (or TEST_PW) for the others.
export const users = { kuplero: 'kuplero@tes.ti', admin: 'admin@tes.ti', demo: 'demo@kupla.org' } as const

export function password(email: string = users.kuplero) {
  const demo = email === users.demo
  const pw = demo ? process.env.DEMO_PW : (process.env.E2E_PW ?? process.env.TEST_PW)
  if (!pw)
    throw new Error(
      `${demo ? 'DEMO_PW' : 'E2E_PW (or TEST_PW)'}, the password of ${email}, is not set: run through \`bun run e2e\` (../sites/.env.common)`
    )
  return pw
}

// Flags the test scripts below set on the page's window
declare global {
  interface Window {
    __msgShown: boolean // watchMessage: the message snackbar has opened
  }
}

// Click an opener (data-dialog) and wait until one more dialog is open. local.js opens it with showModal() in
// the click, which also focuses it at once (htmx focuses an [autofocus] field of the content after the swap).
export async function openDialog(page: Page, opener: Locator) {
  const open = () => document.querySelectorAll('dialog[open]').length
  const before = await page.evaluate(open)
  await opener.click()
  await page.waitForFunction((n) => document.querySelectorAll('dialog[open]').length > n, before)
}

export async function login(page: Page, email: string = users.kuplero, pw: string = password(email)) {
  await page.goto('/login')
  await page.locator('input[name=username]').fill(email)
  await page.locator('input[name="current-password"]').fill(pw)
  await page.getByRole('button', { name: 'Sign In' }).click()
  // the signed-in page has the app bar (side bar or bottom bar) and the run id of the server process
  await expect(
    page.locator('#appbar'),
    `login as ${email} failed: check ${email === users.demo ? 'DEMO_PW' : 'E2E_PW'}`
  ).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-run', /.+/)
  await pageLoaded(page)
}

// hx-confirm uses window.confirm: answer it instead of showing a real dialog
export function answerConfirms(page: Page, accept: boolean) {
  page.on('dialog', (d) => (accept ? d.accept() : d.dismiss()))
}

// The "Settings", "Staff" or "Admin" menu: in the side bar (laptop), or in the side popover that the top bar button
// opens (phones and tablets). Returns the open <details>.
export async function openMenu(page: Page, name: 'Settings' | 'Staff' | 'Admin') {
  const isSidebar = (await page.locator('body[data-nav=side]').count()) > 0
  let bar = page.locator('#appbar')
  if (!isSidebar) {
    await openSidePopover(page)
    bar = page.locator('#dialog-sidemodal')
  }
  // a <details>: Settings is open on phones and tablets, closed in the side bar. Check its state, not the
  // links' visibility, which reads false while the popover still slides in
  const menu = bar.locator('details', { has: page.locator('summary', { hasText: name }) })
  if (!(await menu.evaluate((d: HTMLDetailsElement) => d.open))) await menu.locator('summary').click()
  return menu
}

// An entry of the Settings menu that opens a dialog. dialog: its id, as in the entry's data-dialog ('dialog-logout')
export async function openSettingsEntry(page: Page, dialog: string) {
  await openDialog(page, (await openMenu(page, 'Settings')).locator(`a[data-dialog="#${dialog}"]`))
  await expect(page.locator(`#${dialog}`)).toBeVisible()
}

export const openLogout = (page: Page) => openSettingsEntry(page, 'dialog-logout')

// The side popover of the bottom bar layout (phones and tablets), opened by the button in the top bar
export async function openSidePopover(page: Page) {
  await page.locator('button[popovertarget=dialog-sidemodal]:not([popovertargetaction])').click()
  await expect(page.locator('#dialog-sidemodal')).toBeVisible()
}

// Wait until a form dialog has closed after its save, including its history step (local.js dialogHistory calls
// history.back() a moment after the dialog closes): a navigation started before that would be cancelled
export async function waitDialogGone(page: Page) {
  await expect(page.locator('#modal')).toBeHidden()
  await expect.poll(() => page.evaluate(() => !!history.state?.dialog)).toBe(false)
}

// After a dialog has closed: none open
export async function expectNoDialog(page: Page) {
  await expect(page.locator('dialog[open], dialog:popover-open')).toHaveCount(0)
}

// A full page load, then the content: <main> fetches it with htmx (hx-trigger="load delay:100ms") and
// replaces itself, and the same response replaces the app bar (op=tab), so a click before that would hit an
// element that is about to go (an opened <details> of the side bar comes back closed). Needs login() first.
export async function gotoPage(page: Page, path: string) {
  await page.goto(path)
  await pageLoaded(page)
}

async function pageLoaded(page: Page) {
  await expect(page.locator('#main[hx-trigger^=load]')).toHaveCount(0)
  await expect(page.locator('#main')).toBeAttached()
}

// The tank picker: in the modal (the Fill button starts a fill with it) or in the popup over the fill form
// ("Find tank"). Picks the first tank of the pool whose row has the text `name` (the search term too: only the
// pool "all" searches, the others list all their tanks).
export type TankPool = 'own' | 'rental' | 'all' | 'guest'

// The pool is remembered per session. A change reloads the picker with it: wait for that, a search typed
// before would be lost. The pool already selected sends nothing.
export async function selectPool(page: Page, dialog: '#modal' | '#popup', pool: TankPool) {
  const d = page.locator(dialog)
  const radio = d.locator(`input[name=pool][value=${pool}]`)
  await expect(radio).toBeAttached()
  if (await radio.isChecked()) return
  const poolSet = page.waitForResponse((r) => r.url().includes('fills?op=pool'))
  await d.locator('label', { hasText: new RegExp(`^\\s*${pool}\\s*$`) }).click()
  await poolSet
  await expect(d.locator(`input[name=pool][value=${pool}]`)).toBeChecked()
}
export async function pickTank(page: Page, dialog: '#modal' | '#popup', pool: TankPool, name: string) {
  const d = page.locator(dialog)
  await selectPool(page, dialog, pool)
  await d.locator('input[name=search]').fill(name)
  await d.locator('#s-results tr[hx-post]', { hasText: name }).first().click()
  await expect(d).toBeHidden() // closes after the swap
}

// The form for a new fill: the fill button of the tanks page, or on narrow screens the button of the fills page.
// The fill button opens the tank picker and starts the timer, the timer button opens the form. The timer is
// per user and the three projects run at the same time as the same user: the timer may already run (a click
// opens the form), and the form's tank may be another project's. Pick the tank in the form (Find tank).
export async function openNewFill(page: Page) {
  const button = page.locator('#timerbutton')
  const timer = page.locator('button#timerbutton[hx-get="/htmx/auth/fills?op=new"]')
  await gotoPage(page, '/tanks')
  if ((await button.count()) === 0) await gotoPage(page, '/fills')
  if ((await timer.count()) === 0) {
    await openDialog(page, button)
    await pickTank(page, '#modal', 'all', 'kupla-')
    await expect(timer).toBeVisible()
  }
  await openDialog(page, timer)
  const form = page.locator('#modal form')
  await expect(form.locator('input[name=hours]')).toBeVisible()
  return form
}

// Tanks. The three projects run at the same time as the same user, so each test tank gets a name of its own.

export const tankForm = (page: Page) => page.locator('#modal form')
export const card = (page: Page, name: string) => page.locator('li.rcard', { hasText: name })

// the "Tank" button of the header: an empty form without a selected tank, the selected tank's form otherwise
export async function openTankForm(page: Page) {
  await openDialog(page, page.locator('button[hx-get="/htmx/auth/tanks?op=edit"]'))
  await expect(tankForm(page).locator('input[name=name]')).toBeVisible()
  return tankForm(page)
}

export async function createTank(page: Page, name: string) {
  const form = await openTankForm(page)
  await expect(form.locator('input[name=name]')).toHaveValue('')
  await form.locator('input[name=name]').fill(name)
  await form.locator('input[name=inspect]').fill('2030-06-30')
  const messageShown = await watchMessage(page)
  await page.locator('#modal button[type=submit]').click()
  await messageShown()
  await expect(card(page, name)).toBeVisible()
  await waitDialogGone(page)
}

// at most 30 characters (the name field's maxlength): longer names would be cut and collide
export const uniqueName = () =>
  `e2e ${test.info().project.name.slice(0, 4)} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// Whether the message snackbar opened at any time after this call: it closes again by itself after 3 s, and a
// check at one moment could miss it on a slow run
export async function watchMessage(page: Page) {
  await page.evaluate(() => {
    window.__msgShown = false
    document
      .querySelector('#sb-message')!
      .addEventListener('toggle', (e) => (e as ToggleEvent).newState === 'open' && (window.__msgShown = true))
  })
  return () => expect.poll(() => page.evaluate(() => window.__msgShown), 'message shown').toBe(true)
}

// Message of the day (src/srvs/motd.ts). The staff dialogs are in the Staff menu (pages/settings/staff/).

export const motdBar = (page: Page) => page.locator('#sb-motd')

export async function openStaffDialog(page: Page, op: 'newmotd' | 'delmotd') {
  await openDialog(page, (await openMenu(page, 'Staff')).locator(`a[hx-get="/htmx/auth/staff?op=${op}"]`))
}

// a date as the date input takes it, in local time (the browser and the app run on the same machine)
export const dateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// The "Message all" form, filled but not sent. from / until: dates (the times keep the form's defaults);
// left out, the form's defaults stay (now, now + 7 days). staff: the audience toggle off (staff only).
export async function fillMotd(page: Page, text: string, opts: { staff?: boolean; from?: Date; until?: Date } = {}) {
  await openStaffDialog(page, 'newmotd')
  const form = page.locator('#modal form')
  await expect(form.locator('textarea[name=message]')).toBeVisible()
  if (opts.staff) {
    // BeerCSS keeps the switch's checkbox off screen: click the switch, as a person would
    const audience = form.locator('input[name=audience]')
    await form.locator('label.switch:has(input[name=audience])').click()
    await expect(audience).not.toBeChecked()
  }
  if (opts.from) await form.locator('input[name=fromDate]').fill(dateInput(opts.from))
  if (opts.until) await form.locator('input[name=untilDate]').fill(dateInput(opts.until))
  await form.locator('textarea[name=message]').fill(text)
  return form
}

// The HX-Trigger header of the next page content (op=tab), where a message of the day comes: start before the
// navigation or login, await after it
export function nextTabTrigger(page: Page) {
  return page
    .waitForResponse((r) => r.url().includes('op=tab'))
    .then(async (r) => (await r.headerValue('HX-Trigger')) ?? '')
}

// POST from the page as htmx would (the session cookie, the run id); returns the HTTP status
export function postFromPage(page: Page, url: string, form: Record<string, string> = {}) {
  return page.evaluate(
    async ({ url, form }) => {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'X-Run-Id': document.body.dataset.run ?? '', 'HX-Request': 'true' },
        body: new URLSearchParams(form),
      })
      return res.status
    },
    { url, form }
  )
}
