import { expect, test } from '@playwright/test'
import {
  answerConfirms,
  dateInput,
  fillMotd,
  gotoPage,
  login,
  openMenu,
  openStaffDialog,
  postFromPage,
  uniqueName,
  users,
  waitDialogGone,
  watchMessage,
} from './helpers'
import { needDb, sql } from './mail'

// Message of the day: the staff dialogs (pages/settings/staff/) and who may use them. These tests run on all three
// devices at the same time and must not put a message on anyone's screen: they only store messages that start
// tomorrow, or forms the server refuses. A message that shows is tested in motd-live.spec.ts, after all the others.

needDb()

const storedRows = (text: string) => sql('SELECT id, deleted_by FROM motd WHERE message = ?', [text])

test('motd: a member has no Staff menu, and the staff ops are refused', async ({ page }) => {
  await login(page, users.kuplero)
  await gotoPage(page, '/tanks')
  await openMenu(page, 'Settings') // the menus are there (on phones and tablets: the side popover is open)
  await expect(page.locator('details summary', { hasText: 'Staff' })).toHaveCount(0)

  // hxGet.ts / hxPost.ts refuse the staff page before any op runs (403, and the session would be ended)
  const getStatus = await page.evaluate(async () => {
    const res = await fetch('/htmx/auth/staff?op=delmotd', {
      headers: { 'X-Run-Id': document.body.dataset.run ?? '', 'HX-Request': 'true' },
    })
    return res.status
  })
  expect(getStatus).toBe(403)
  const text = `${uniqueName()} member post`
  expect(await postFromPage(page, '/htmx/auth/staff?op=newmotd', { message: text })).toBe(403)
  expect(await storedRows(text)).toHaveLength(0)
})

test('motd: the form refuses a blank text and an expiry before the start, and stores nothing', async ({ page }) => {
  await login(page, users.admin)
  await gotoPage(page, '/tanks')
  const tomorrow = new Date(Date.now() + 86400_000)
  const text = `${uniqueName()} refused`

  // only spaces: gets past `required`, but the server trims it to nothing
  const form = await fillMotd(page, '   ', { staff: true, from: tomorrow })
  const message = form.locator('textarea[name=message]')
  await page.locator('#modal button[type=submit]').click()
  await expect.poll(() => message.evaluate((t: HTMLTextAreaElement) => t.validationMessage)).not.toBe('')
  await expect(page.locator('#modal')).toBeVisible()

  // a real text (clears the field error), but the expiry is the day before the start
  await message.fill(text)
  const until = form.locator('input[name=untilDate]')
  await until.fill(dateInput(new Date(tomorrow.getTime() - 86400_000)))
  await page.locator('#modal button[type=submit]').click()
  await expect.poll(() => until.evaluate((i: HTMLInputElement) => i.validationMessage)).not.toBe('')
  await expect(page.locator('#modal')).toBeVisible()
  expect(await storedRows(text)).toHaveLength(0)
})

test('motd: staff stores a message that starts tomorrow, and cancels it', async ({ page }) => {
  await login(page, users.admin)
  await gotoPage(page, '/tanks')
  const text = `${uniqueName()} scheduled`
  await fillMotd(page, text, { staff: true, from: new Date(Date.now() + 86400_000) })
  const messageShown = await watchMessage(page)
  await page.locator('#modal button[type=submit]').click()
  await messageShown()
  await waitDialogGone(page)
  const [row] = await storedRows(text)
  expect(row, 'the message is stored').toBeDefined()

  // "Cancel msg" lists it (the view has the messages not yet valid too); a click and the confirm cancel it
  answerConfirms(page, true)
  await openStaffDialog(page, 'delmotd')
  const line = page.locator('#modal tr[hx-post]', { hasText: text })
  await expect(line).toBeVisible()
  const cancelled = page.waitForResponse((r) => r.url().includes(`op=delmotd&id=${row.id}`))
  await line.click()
  expect((await cancelled).status()).toBe(200)
  await expect(line).toHaveCount(0)
  expect((await storedRows(text))[0].deleted_by).not.toBe(0)
})
