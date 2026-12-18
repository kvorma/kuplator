import { expect, type Page, test } from '@playwright/test'
import { expectNoDialog, gotoPage, login, openSettingsEntry, openSidePopover } from './helpers'

// Each dialog opens and closes with its own button, Esc and back (local.js dialogHistory: while a dialog is open
// there is one extra history entry, and back closes the dialog). After closing: no dialog open,
// and the history does not grow however often a dialog is opened.

type Case = {
  name: string
  path: string
  id: string // the dialog element
  open: (page: Page) => Promise<unknown>
  button: (page: Page) => Promise<unknown> // its own close button
  bottomBarOnly?: boolean
}

const cases: Case[] = [
  {
    name: 'modal (tank form)',
    path: '/tanks',
    id: 'modal',
    open: (page) => page.locator('button[hx-get="/htmx/auth/tanks?op=edit"]').click(),
    button: (page) => page.locator('#modal').getByRole('button', { name: 'Cancel' }).click(),
  },
  {
    name: 'popup (log entry: mark fixed)',
    path: '/logs',
    id: 'popup',
    // the first visible one: narrow layouts keep some columns in the DOM but hidden
    open: (page) => page.locator('button[hx-get^="/htmx/auth/logs?op=fix"]').filter({ visible: true }).first().click(),
    button: (page) => page.locator('#popup').getByRole('button', { name: 'Cancel' }).click(),
  },
  {
    name: 'appearance',
    path: '/tanks',
    id: 'dialog-palette',
    open: (page) => openSettingsEntry(page, 'dialog-palette'),
    button: (page) => page.locator('#dialog-palette').getByRole('button', { name: 'Close' }).click(),
  },
  {
    name: 'logout',
    path: '/tanks',
    id: 'dialog-logout',
    open: (page) => openSettingsEntry(page, 'dialog-logout'),
    button: (page) => page.locator('#dialog-logout').getByRole('button', { name: 'Cancel' }).click(),
  },
  {
    name: 'side popover',
    path: '/tanks',
    id: 'dialog-sidemodal',
    open: (page) => openSidePopover(page),
    button: (page) => page.locator('#dialog-sidemodal button[popovertargetaction=hide]').click(),
    bottomBarOnly: true,
  },
]

const closers = {
  button: (page: Page, c: Case) => c.button(page),
  Esc: (page: Page) => page.keyboard.press('Escape'),
  back: (page: Page) => page.evaluate(() => history.back()),
}

const historyState = (page: Page) => page.evaluate(() => ({ length: history.length, dialog: !!history.state?.dialog }))

test.beforeEach(async ({ page }) => {
  await login(page)
})

for (const c of cases) {
  for (const [how, close] of Object.entries(closers)) {
    test(`${c.name} closes with ${how}`, async ({ page }) => {
      await gotoPage(page, c.path)
      const bottomBar = (await page.locator('body[data-nav=bottom]').count()) > 0
      test.skip(!!c.bottomBarOnly && !bottomBar, 'only in the bottom bar layout')

      const url = page.url()
      const before = await historyState(page)
      const dialog = page.locator(`#${c.id}`)

      for (let round = 1; round <= 3; round++) {
        await c.open(page)
        await expect(dialog).toBeVisible()
        await expect.poll(async () => (await historyState(page)).dialog, `round ${round}: entry added`).toBe(true)

        await close(page, c)
        await expect(dialog).toBeHidden()
        await expectNoDialog(page)
        await expect.poll(async () => (await historyState(page)).dialog, `round ${round}: entry left`).toBe(false)
      }
      expect((await historyState(page)).length).toBeLessThanOrEqual(before.length + 1)
      expect(page.url()).toBe(url)
      await expect(page.locator('#appbar')).toBeVisible() // still on the page, signed in
    })
  }
}

test('Forward after a dialog has closed steps back over its entry: the dialog stays closed, the page stays', async ({
  page,
}) => {
  await gotoPage(page, '/tanks')
  const c = cases[0]! // the tank form
  const url = page.url()
  // a marker in the page: an htmx history restore would replace <main> and lose it
  await page.evaluate(() => document.querySelector('#main')!.setAttribute('data-e2e', 'still here'))

  await c.open(page)
  await expect.poll(async () => (await historyState(page)).dialog).toBe(true)
  await c.button(page)
  await expect.poll(async () => (await historyState(page)).dialog).toBe(false)

  await page.evaluate(() => history.forward())
  await page.waitForTimeout(300)
  await expect.poll(async () => (await historyState(page)).dialog).toBe(false)
  await expectNoDialog(page)
  expect(page.url()).toBe(url)
  await expect(page.locator('#main[data-e2e="still here"]')).toHaveCount(1)
})
