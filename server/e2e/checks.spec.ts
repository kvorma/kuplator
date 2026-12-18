import { expect, test } from '@playwright/test'
import { gotoPage, login, openDialog, openMenu, openSettingsEntry, openTankForm, postFromPage, users } from './helpers'

// Single checks of things no other spec covers

test('a label click focuses its field', async ({ page }) => {
  await login(page)
  await gotoPage(page, '/tanks')
  const form = await openTankForm(page)
  // BeerCSS labels have pointer-events: none, so a click on one lands on its field below: click where a person
  // would, at the label's position (Playwright refuses to click the label element itself)
  // the field may be scrolled out of view, and the dialog moves while it opens: wait for a steady position
  const clickAt = async (label: string) => {
    const el = form.locator(`label[for=${label}]`)
    await el.scrollIntoViewIfNeeded()
    let box = (await el.boundingBox())!
    await expect
      .poll(async () => {
        const now = (await el.boundingBox())!
        const steady = now.x === box.x && now.y === box.y
        box = now
        return steady
      })
      .toBe(true)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  await clickAt('f-notes')
  await expect(form.locator('textarea[name=notes]')).toBeFocused()
  await clickAt('f-name')
  await expect(form.locator('input[name=name]')).toBeFocused()
})

test('login page: a system theme change posts nothing', async ({ page }) => {
  const posts: string[] = []
  page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()))
  await page.goto('/login')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForTimeout(500)
  expect(posts).toEqual([])
})

test('admin: user search lists matches, takes "(" and opens the first match with Enter', async ({ page }) => {
  await login(page, users.admin)
  await gotoPage(page, '/tanks')
  await openDialog(page, (await openMenu(page, 'Admin')).locator('a[hx-get="/htmx/auth/admin?op=account"]'))
  const search = page.locator('#modal input[name=search]')
  await expect(search).toBeVisible()
  const results = page.locator('#s-results')

  await search.fill('(')
  await expect(results.locator('tr').first()).toBeVisible()
  await expect(page.locator('#sb-error')).toBeHidden()

  await search.fill('Test ')
  await expect(results).toContainText('Test Admin')
  await expect(results).toContainText('Test Kuplero')
  await expect(results.locator('tr').first()).toContainText('Test Admin') // sorted by name, first in bold
  await search.press('Enter')
  await expect(page.locator('#modal legend', { hasText: 'User:' })).toContainText('Test Admin')
})

// Light and dark have their own background settings. A system scheme change in "System" mode is reported to the
// server, which answers with the settings of the new scheme (setdata): the palette sliders and the page's css
// variables follow (updatePalette in local.js). The three projects share the user and write the same values.
test('palette: the blur follows a system color scheme change', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await login(page)
  await gotoPage(page, '/tanks')
  await openSettingsEntry(page, 'dialog-palette')
  const palette = page.locator('#dialog-palette')
  const blur = palette.locator('#blur-keeper')
  const posted = (part: string) =>
    page.waitForResponse((r) => r.url().includes(part) && r.request().method() === 'POST')
  const rootBlur = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--blurvalue'))

  // "System": the form posts the theme on change
  const auto = palette.locator('#theme-auto')
  if (!(await auto.isChecked())) {
    const themeSet = posted('op=palette&act=theme')
    await palette.locator('label', { has: auto }).click()
    await themeSet
  }

  const setBlur = async (value: string) => {
    const saved = posted('act=blur')
    await blur.fill(value)
    await saved
  }
  const switchTo = async (colorScheme: 'light' | 'dark') => {
    const reported = posted('browser?op=theme')
    await page.emulateMedia({ colorScheme })
    await reported
  }

  await setBlur('3') // light
  await switchTo('dark')
  await setBlur('7') // dark
  await expect.poll(rootBlur).toBe('7px')

  await switchTo('light')
  await expect(blur).toHaveValue('3')
  await expect.poll(rootBlur).toBe('3px')
  await expect(palette.locator('output[for=blur-keeper]')).toHaveText('3')

  await switchTo('dark')
  await expect(blur).toHaveValue('7')
  await expect.poll(rootBlur).toBe('7px')
})

// hxFieldErr: the server names the field, local.js finds it in the form that sent the request (fielderror)
test('account: a name already in use is marked on the name field', async ({ page }) => {
  await login(page, users.kuplero)
  await gotoPage(page, '/tanks')
  await openDialog(page, (await openMenu(page, 'Settings')).locator('a[hx-get="/htmx/auth/user?op=account"]'))
  const form = page.locator('#modal form[hx-post="/htmx/auth/user?op=account&act=name"]')
  const name = form.locator('input[name=name]')
  await name.fill('test ADMIN') // the seed admin's name, in another case: refused before anything is stored
  const answer = page.waitForResponse((r) => r.url().includes('op=account&act=name'))
  await form.locator('button[type=submit]').click()
  expect((await answer).status()).toBe(409)
  await expect.poll(() => name.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe('already in use')
})

test('account: a wrong current password is marked on the current password field', async ({ page }) => {
  await login(page, users.kuplero)
  await gotoPage(page, '/tanks')
  await openDialog(page, (await openMenu(page, 'Settings')).locator('a[hx-get="/htmx/auth/user?op=account"]'))
  const form = page.locator('#modal form[hx-post="/htmx/auth/user?op=account&act=passwd"]')
  const current = form.locator('input[name="current-password"]')
  await current.fill('not the password')
  await form.locator('input[name="new-password"]').fill('Uusi-salasana-42') // never stored: the check fails first
  const answer = page.waitForResponse((r) => r.url().includes('op=account&act=passwd'))
  await form.locator('button[type=submit]').click()
  expect((await answer).status()).toBe(400)
  await expect.poll(() => current.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe('Wrong password')
  await expect(page.locator('#sb-error')).toBeHidden()
  // the next edit clears it
  await current.fill('x')
  expect(await current.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe('')
})

// A statistic with staff: true (stats in pages/stats/index.tsx): left out of a member's menu, refused if posted
test('stats: the expired filter report is not in the menu of a member, and its id is refused', async ({ page }) => {
  await login(page, users.kuplero)
  await gotoPage(page, '/stats')
  await expect(page.locator('#select1 option')).not.toHaveCount(0)
  await expect(page.locator('#select1 option', { hasText: 'Expired filter' })).toHaveCount(0)
  expect(await postFromPage(page, '/htmx/auth/stats?op=select1', { select1: '1005' })).toBe(403)
})

test('stats: staff open the expired filter report', async ({ page }) => {
  await login(page, users.admin)
  await gotoPage(page, '/stats')
  const option = page.locator('#select1 option', { hasText: 'Expired filter' })
  const answered = page.waitForResponse((r) => r.url().includes('stats?op=select1'))
  await page.locator('#select1').selectOption((await option.getAttribute('value'))!)
  expect((await answered).status()).toBe(200)
  await expect(page.locator('thead th', { hasText: 'over' })).toBeVisible()
  await expect(page.locator('thead th', { hasText: 'email' })).toHaveCount(0)
})
