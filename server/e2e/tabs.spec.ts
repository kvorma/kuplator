import { expect, type Page, test } from '@playwright/test'
import {
  card,
  createTank,
  gotoPage,
  login,
  openDialog,
  openMenu,
  openSettingsEntry,
  openTankForm,
  postFromPage,
  uniqueName,
  users,
  waitDialogGone,
  watchMessage,
} from './helpers'

// Two tabs of one login share the server session (one cookie, one Session). What a request changes must come
// from the request itself, not from what the other tab opened last.

// A log entry of the signed-in user on the boat the page shows, made with a POST as the form would
async function newLog(page: Page, route: string, issues = '') {
  const ship = await page.locator('#select1').inputValue()
  const form = { select1: ship, ehours: '1', fuelu: '1', route, notes: 'e2e two tabs', issues }
  expect(await postFromPage(page, '/htmx/auth/logs?op=new&id=0', form)).toBeLessThan(400)
}

const logCard = (page: Page, route: string) => page.locator('li.hcard', { hasText: `Route: ${route}` })

// two tabs on the logs page with two new entries of the user
async function twoTabs(page: Page, issues: boolean) {
  await login(page)
  await gotoPage(page, '/logs')
  const a = uniqueName()
  const b = uniqueName()
  await newLog(page, a, issues ? `issue ${a}` : '')
  await newLog(page, b, issues ? `issue ${b}` : '')
  await gotoPage(page, '/logs')
  const other = await page.context().newPage()
  await gotoPage(other, '/logs')
  return { a, b, other }
}

test('a log entry form saves into its own entry, not the one the other tab opened last', async ({ page }) => {
  const { a, b, other } = await twoTabs(page, false)
  const route = page.locator('#modal input[name=route]')

  await openDialog(page, logCard(page, a))
  await expect(route).toHaveValue(a)
  await openDialog(other, logCard(other, b))
  await expect(other.locator('#modal input[name=route]')).toHaveValue(b)

  const edited = uniqueName()
  await route.fill(edited)
  await page.locator('#modal').getByRole('button', { name: 'Submit' }).click()
  await waitDialogGone(page)

  await gotoPage(page, '/logs')
  await expect(logCard(page, edited)).toHaveCount(1)
  await expect(logCard(page, a)).toHaveCount(0)
  await expect(logCard(page, b)).toHaveCount(1)
})

test('the issue popup marks its own entry fixed, not the one the other tab opened last', async ({ page }) => {
  const { a, b, other } = await twoTabs(page, true)

  // the tool row of the entry's card opens the popup (the card also shows in the issues column: the first one)
  await openDialog(page, logCard(page, a).locator('button[hx-get*="op=fix"]').filter({ visible: true }).first())
  await openDialog(other, logCard(other, b))

  const popup = page.locator('#popup')
  await popup.locator('label.switch:has(input[name=fixed])').click()
  await expect(popup.locator('input[name=fixed]')).toBeChecked()
  await popup.getByRole('button', { name: 'Submit' }).click()
  await expect(popup).toBeHidden()

  await gotoPage(page, '/logs')
  await expect(
    logCard(page, a)
      .filter({ hasText: /Fixed: \d{4}/ })
      .first()
  ).toBeVisible()
  await expect(logCard(page, b).filter({ hasText: /Fixed: \d{4}/ })).toHaveCount(0)
})

// The admin's user dialog, opened on the user that the search for `name` finds first (Enter)
async function openUser(page: Page, name: string) {
  await openDialog(page, (await openMenu(page, 'Admin')).locator('a[hx-get="/htmx/auth/admin?op=account"]'))
  const search = page.locator('#modal input[name=search]')
  await search.fill(name)
  await expect(page.locator('#s-results tr').first()).toContainText(name)
  await search.press('Enter')
  await expect(page.locator('#modal legend', { hasText: 'User:' })).toContainText(name)
}

// Saves the name and email unchanged, so nothing changes. Saved into the other tab's user, the name would be
// refused as taken (409).
test("an admin's user form saves into its own user, not the one the other tab opened last", async ({ page }) => {
  await login(page, users.admin)
  await gotoPage(page, '/tanks')
  const other = await page.context().newPage()
  await gotoPage(other, '/tanks')

  await openUser(page, 'Test Kuplero')
  await openUser(other, 'Test Admin')

  const saved = await watchMessage(page)
  const answer = page.waitForResponse((r) => r.url().includes('act=name'))
  await page.locator('#modal form:has(input[name=name])').getByRole('button', { name: 'Change' }).click()
  expect((await answer).status()).toBeLessThan(400)
  await saved()
})

test("the Tank button opens the tank this tab has selected, not the other tab's", async ({ page }) => {
  await login(page)
  await gotoPage(page, '/tanks')
  const a = uniqueName()
  const b = uniqueName()
  await createTank(page, a)
  await createTank(page, b)
  const other = await page.context().newPage()
  await gotoPage(other, '/tanks')

  // a card click selects its tank (#select1), which the select posts: the other tab's post comes last
  for (const [p, name] of [
    [page, a],
    [other, b],
  ] as const) {
    const posted = p.waitForResponse((r) => r.url().includes('op=select1'))
    await card(p, name).click()
    await posted
  }

  const form = await openTankForm(page)
  await expect(form.locator('input[name=name]')).toHaveValue(a)
})

test("a compressor change answers with the statistic this tab shows, not the other tab's", async ({ page }) => {
  await login(page)
  await gotoPage(page, '/stats')
  const other = await page.context().newPage()
  await gotoPage(other, '/stats')

  const show = async (p: Page, stat: string, header: string) => {
    const answer = p.waitForResponse((r) => r.url().includes('op=select1'))
    await p.locator('#select1').selectOption(stat)
    await answer
    await expect(p.locator('#column1 thead')).toContainText(header)
  }
  await show(page, '1002', 'expiry') // Inspections expiry
  await show(other, '1003', 'count') // Fills this year

  const select = page.locator('#select2')
  const current = await select.inputValue()
  const comp = await select
    .locator('option')
    .evaluateAll((os, cur) => os.map((o) => (o as HTMLOptionElement).value).find((v) => v !== cur), current)
  const answer = page.waitForResponse((r) => r.url().includes('op=compressor'))
  await select.selectOption(comp!)
  await answer
  await expect(page.locator('#column1 thead')).toContainText('expiry')
})

// The admin: the other tests do not depend on the admin's view (cards or table), which this one changes. The three
// projects run it at the same time, so the list must follow this tab's toggle, whatever the others set.
test('the view toggle redraws the fills list of this tab, whatever page the other tab opened last', async ({
  page,
}) => {
  await login(page, users.admin)
  const mobile = (await page.locator('body[data-dev=mobile]').count()) > 0
  await gotoPage(page, mobile ? '/fills' : '/tanks') // where the fills list shows
  const other = await page.context().newPage()
  await gotoPage(other, '/logs')

  await openSettingsEntry(page, 'dialog-palette')
  const toggle = page.locator('#dialog-palette input[hx-post*="act=view"]')
  const cards = !(await toggle.isChecked()) // the view after the click
  const answer = page.waitForResponse((r) => r.url().includes('act=view'))
  await page.locator('#dialog-palette label.switch:has(input[hx-post*="act=view"])').click()
  await answer
  await expect(page.locator(cards ? '#column2 ul.hcards' : '#column2 table.hrows')).toHaveCount(1)
})
