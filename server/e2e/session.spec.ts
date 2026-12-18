import { expect, test } from '@playwright/test'
import { card, createTank, gotoPage, login, openLogout, uniqueName, users } from './helpers'

// Login and logout with the seed users

test('login as a member and log out', async ({ page }) => {
  await login(page, users.kuplero)
  await openLogout(page)
  await page.locator('#dialog-logout').getByRole('button', { name: 'Logout' }).click()
  await expect(page).toHaveURL(/\/login$/)
  // the session is gone: the app sends the visitor back to the login page
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
})

test('the logout dialog closes with Cancel and with Esc', async ({ page }) => {
  await login(page, users.kuplero)
  const dialog = page.locator('#dialog-logout')

  await openLogout(page)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  await openLogout(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.locator('#appbar')).toBeVisible() // still signed in
})

test('an admin can sign in', async ({ page }) => {
  await login(page, users.admin)
})

// A page rendered by an earlier server process (a restart) has another run id in <body data-run>, sent back in
// X-Run-Id. hxPost.ts does not apply its POST: it answers the 'reload' error snackbar, which reloads the page.
test('a POST from a page of an earlier server process is refused and the page reloads', async ({ page }) => {
  await login(page, users.kuplero)
  await gotoPage(page, '/tanks')
  const name = uniqueName()
  await createTank(page, name)

  await page.evaluate(() => (document.body.dataset.run = 'stale'))
  const answer = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('op=select1'))
  await card(page, name).click()
  expect((await answer).status()).toBe(409)
  await expect(page.locator('#sb-error')).toContainText('Server restarted')
  // after the reload the page has the current run id again. A read during the reload fails (its page is gone):
  // not yet
  const run = () => page.evaluate(() => document.body.dataset.run).catch(() => 'stale')
  await expect.poll(run).not.toBe('stale')
})
