import { expect, test } from '@playwright/test'
import { gotoPage, login, openNewFill, openSettingsEntry, openTankForm, uniqueName, users } from './helpers'

// The read-only demo user (role demo, dev data of sql/sqlite/seed.ts): it can look at everything
// and use the selects and the tank picker, but a form that would change data is refused with a snackbar
// (viewPosts in src/htmx/ctrl/hxPost.ts). The forms stay open.

const refused = 'Demo account: changes are not saved'

test.beforeEach(async ({ page }) => {
  await login(page, users.demo)
})

// the demo message of the day (motd table, sql/sqlite/40_special.sql), sent once per session with the first
// page content (op=tab in src/htmx/ctrl/hxGet.ts). It stays 20 s or until tapped.
test('demo: the welcome message shows after login, and not again in the same session', async ({ page }) => {
  const motd = page.locator('#sb-motd')
  await expect(motd).toBeVisible()
  await expect(motd).toContainText('Welcome, visitor')
  await motd.click()
  await expect(motd).toBeHidden()
  await page.evaluate(() => document.querySelector('#sb-motd p')?.remove()) // a new message would add it again
  await gotoPage(page, '/stats')
  await expect(motd).toBeHidden()
  await expect(motd).not.toContainText('Welcome')
})

test('demo: a select in the header works', async ({ page }) => {
  await gotoPage(page, '/stats')
  const select = page.locator('#select1')
  const values = await select.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
  const current = await select.inputValue()
  const other = values.find((v) => v !== current)
  expect(other, 'the statistics select has more than one entry').toBeDefined()
  const answered = page.waitForResponse((r) => r.url().includes('stats?op=select1'))
  await select.selectOption(other ?? current)
  expect((await answered).status()).toBe(200)
  await expect(page.locator('#sb-error')).toBeHidden()
})

test('demo: the tank picker starts the fill timer, but the fill is not saved', async ({ page }) => {
  const form = await openNewFill(page) // the fill button, the tank picker and the timer
  const hint = await form.locator('input[name=hours]').getAttribute('placeholder')
  await form.locator('input[name=hours]').fill(String(Number(hint || '0') + 1))
  await page.locator('#modal button[type=submit]').click()
  await expect(page.locator('#sb-error')).toContainText(refused)
  await expect(page.locator('#modal')).toBeVisible()
})

test('demo: a new tank is not saved', async ({ page }) => {
  await gotoPage(page, '/tanks')
  const form = await openTankForm(page)
  await form.locator('input[name=name]').fill(uniqueName())
  await form.locator('input[name=inspect]').fill('2030-06-30')
  await page.locator('#modal button[type=submit]').click()
  await expect(page.locator('#sb-error')).toContainText(refused)
  await expect(page.locator('#modal')).toBeVisible()
})

// The palette settings are allowed, but all demo sessions share them: no image url of its own, which the other
// visitors would see (setBackground in pages/settings/user/palette.tsx)
test('demo: the background image of its own is disabled and refused', async ({ page }) => {
  await gotoPage(page, '/tanks')
  await openSettingsEntry(page, 'dialog-palette')
  const palette = page.locator('#dialog-palette')
  await expect(palette.locator('input[name=radiobg][value=url]')).toBeDisabled()
  await expect(palette.locator('input[name=bgurl]')).toBeDisabled()

  // the form would not send it: post it directly
  const trigger = await page.evaluate(async () => {
    const res = await fetch('/htmx/auth/user?op=palette&act=bg', {
      method: 'POST',
      headers: { 'X-Run-Id': document.body.dataset.run ?? '', 'HX-Request': 'true' },
      body: new URLSearchParams({ radiobg: 'url', bgurl: 'https://example.com/x.webp' }),
    })
    return res.headers.get('HX-Trigger') ?? ''
  })
  expect(trigger).toContain(refused)
})
