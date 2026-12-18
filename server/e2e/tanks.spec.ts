import { expect, test } from '@playwright/test'
import { card, createTank, gotoPage, login, openTankForm, uniqueName, watchMessage } from './helpers'

// Save and delete a tank. The three projects run at the same time as the same user, so each tank gets a name of
// its own. Selection (the clicked card) is per session, so the projects do not disturb each other there.

test.beforeEach(async ({ page }) => {
  await login(page)
  await gotoPage(page, '/tanks')
})

test('a new tank is saved and shows as a card', async ({ page }) => {
  const name = uniqueName()
  await createTank(page, name)
  await expect(card(page, name)).toContainText('2030-06') // inspection due, shown as a month
})

test('a second tank with the same name (in another case) is refused on the name field', async ({ page }) => {
  const name = uniqueName()
  await createTank(page, name)
  const form = await openTankForm(page)
  await form.locator('input[name=name]').fill(name.toUpperCase())
  await form.locator('input[name=inspect]').fill('2030-06-30')
  await page.locator('#modal button[type=submit]').click()
  // hxFieldErr: the field gets a custom validity, the dialog stays open, no snackbar
  const field = form.locator('input[name=name]')
  await expect.poll(() => field.evaluate((i: HTMLInputElement) => i.validationMessage)).not.toBe('')
  await expect(page.locator('#modal')).toBeVisible()
  await expect(card(page, name)).toHaveCount(1) // hasText ignores case: this counts both spellings
})

test('delete a tank: cancelling the confirm keeps the dialog, accepting removes the card', async ({ page }) => {
  const name = uniqueName()
  await createTank(page, name)

  // click the card to select it, then the header button opens its form
  await card(page, name).click()
  await expect(page.locator('#select1')).not.toHaveValue('0')
  const form = await openTankForm(page)
  await expect(form.locator('input[name=name]')).toHaveValue(name)

  const del = page.locator('#modal').getByRole('button', { name: 'Delete' })
  const confirms = { accept: false, seen: 0 }
  page.on('dialog', (d) => {
    confirms.seen++
    return confirms.accept ? d.accept() : d.dismiss()
  })

  await del.click()
  await expect.poll(() => confirms.seen).toBe(1)
  await expect(page.locator('#modal')).toBeVisible()
  await expect(card(page, name)).toBeVisible()

  confirms.accept = true
  const messageShown = await watchMessage(page)
  await del.click()
  await messageShown()
  await expect(page.locator('#modal')).toBeHidden()
  await expect(card(page, name)).toHaveCount(0)
})
