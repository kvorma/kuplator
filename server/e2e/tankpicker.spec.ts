import { expect, type Locator, type Page, test } from '@playwright/test'
import { login, openDialog, openNewFill, pickTank, selectPool, watchMessage } from './helpers'

// The tank picker of the fill form ("Find tank"): fill a club tank or another member's tank. It opens in the
// popup dialog on top of the form, so the form keeps what was typed in it.
// The seed test users own no tanks. Club tanks are owned by Urmas and named kupla-<n>.

// the rows that pick a tank (the list may also have a "no matches" or "showing first 10" row)
const results = (page: Page) => page.locator('#popup #s-results tr[hx-post]')
const submit = (page: Page) => page.locator('#modal button[type=submit]')

// opens the picker over the form and searches all tanks for `term`
async function findTank(page: Page, form: Locator, term: string) {
  await openDialog(page, form.getByRole('button', { name: 'Find tank' }))
  const popup = page.locator('#popup')
  await expect(popup.locator('input[name=search]')).toBeVisible()
  await selectPool(page, '#popup', 'all')
  const search = popup.locator('input[name=search]')
  await search.fill(term)
  // the box also searches on load with an empty term (all tanks): wait until only matches are listed
  await expect(results(page).first()).toBeVisible()
  await expect(results(page).filter({ hasNotText: term })).toHaveCount(0)
  return search
}

test.beforeEach(async ({ page }) => {
  await login(page)
})

test('the hours field shows the latest hours as a hint, with its label above it', async ({ page }) => {
  const form = await openNewFill(page)
  const hours = form.locator('input[name=hours]')
  await expect(hours).toHaveValue('')
  await expect(hours).toHaveAttribute('placeholder', /\d+/)
  // BeerCSS floats the label only for label.active: otherwise label and placeholder overlap
  await expect(form.locator('label[for=f-hours]')).toHaveClass(/\bactive\b/)
})

test('a new fill needs the hours: the form is not sent without them', async ({ page }) => {
  const form = await openNewFill(page)
  await submit(page).click()
  await expect(form.locator('input[name=hours]')).toBeVisible() // still open
  expect(await form.locator('input[name=hours]').evaluate((i: HTMLInputElement) => i.validity.valueMissing)).toBe(true)
})

test('the search lists club tanks, and the "(removed)" placeholder is not offered', async ({ page }) => {
  const form = await openNewFill(page)
  const search = await findTank(page, form, 'kupla-') // waits for a list of matches only
  expect(await results(page).count()).toBeLessThanOrEqual(10)
  await expect(results(page).first()).toContainText('Urmas') // the club

  // a search without matches replaces the old matches
  await search.fill('removed')
  await expect(page.locator('#popup #s-results')).toContainText('no matches')
  await expect(results(page)).toHaveCount(0)
})

test('picking a club tank changes only the tank of the form, and the fill is saved', async ({ page }) => {
  let form = await openNewFill(page)
  // a note of its own: the test runs on three devices at the same time, as the same user
  const note = `e2e ${test.info().project.name} ${Date.now()}`
  await form.locator('textarea[name=notes]').fill(note) // typed before the picker: must survive it
  const hint = await form.locator('input[name=hours]').getAttribute('placeholder')
  const hours = String(Number(hint || '0') + 1)
  await form.locator('input[name=hours]').fill(hours)

  await findTank(page, form, 'kupla-')
  const first = results(page).first()
  const owner = (await first.locator('td').nth(0).innerText()).trim()
  const label = (await first.locator('td').nth(1).innerText()).trim()
  await first.click()

  // the popup closes, the form below has the new tank and still what was typed
  await expect(page.locator('#popup')).toBeHidden()
  await expect(form.locator('legend', { hasText: label })).toContainText(owner)
  await expect(form.locator('input[name=tankid]')).not.toHaveValue('0')
  await expect(form.locator('textarea[name=notes]')).toHaveValue(note)
  await expect(form.locator('input[name=hours]')).toHaveValue(hours)

  const messageShown = await watchMessage(page)
  await submit(page).click()
  await messageShown()
  await expect(page.locator('#sb-error')).toBeHidden()

  // the page refreshes with the new fill on top. Opening it gives the edit form with the tank and the hours
  const card = page.locator('li.hcard', { hasText: note })
  await expect(card).toContainText(label)
  await expect(card).toBeVisible()
  await card.click() // a click on the card opens the form
  form = page.locator('#modal form')
  await expect(form.locator('input[name=hours]')).toHaveValue(hours)
  await expect(form.locator('legend', { hasText: label })).toBeVisible()
  await expect(form.locator('input[name=id]')).not.toHaveValue('0') // an edit, not a new fill
})

test('Cancel in the tank picker goes back to the form', async ({ page }) => {
  const form = await openNewFill(page)
  await form.locator('textarea[name=notes]').fill('kept')
  await findTank(page, form, 'kupla-')
  await page.locator('#popup').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('#popup')).toBeHidden()
  await expect(page.locator('#modal')).toBeVisible()
  await expect(form.locator('textarea[name=notes]')).toHaveValue('kept')
})

// the timer is shared by the projects: the form may have no tank or another project's, so pick one (the server
// checks the tank before the compressor and the hours)
async function withTank(page: Page, form: Locator) {
  await openDialog(page, form.getByRole('button', { name: 'Find tank' }))
  await pickTank(page, '#popup', 'all', 'kupla-')
  await expect(form.locator('input[name=tankid]')).not.toHaveValue('0')
}

// hxFieldErr in the fill form: the browser refuses hours 0 (min 1), a page without that check (here: min removed)
// gets it from the server on the field (nothing is stored)
test('hours 0 is refused on the hours field', async ({ page }) => {
  const form = await openNewFill(page)
  await withTank(page, form)
  const hours = form.locator('input[name=hours]')
  await hours.evaluate((i: HTMLInputElement) => i.removeAttribute('min'))
  await hours.fill('0')
  const answer = page.waitForResponse((r) => r.url().includes('fills?op=new'))
  await submit(page).click()
  expect((await answer).status()).toBe(400)
  await expect.poll(() => hours.evaluate((i: HTMLInputElement) => i.validationMessage)).not.toBe('')
  await expect(page.locator('#modal')).toBeVisible()
  await expect(page.locator('#sb-error')).toBeHidden()
})

// A compressor the server does not know (a stale or tampered page) marks the first radio of the group; choosing
// another radio clears it. Whether WebKit shows the bubble on a radio is a visual check, not tested here.
test('an unknown compressor is marked on the compressor radios, another choice clears it', async ({ page }) => {
  const form = await openNewFill(page)
  await withTank(page, form)
  const radios = form.locator('input[name=compressor]')
  test.skip((await radios.count()) < 2, 'needs two compressors')
  const hours = form.locator('input[name=hours]')
  await hours.fill(String(Number((await hours.getAttribute('placeholder')) || 0) + 1))
  await radios.nth(0).check()
  await radios.nth(0).evaluate((i: HTMLInputElement) => (i.value = '999'))
  const answer = page.waitForResponse((r) => r.url().includes('fills?op=new'))
  await submit(page).click()
  expect((await answer).status()).toBe(400)
  const first = radios.nth(0)
  await expect.poll(() => first.evaluate((i: HTMLInputElement) => i.validationMessage)).not.toBe('')
  await radios.nth(1).check()
  expect(await first.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe('')
})
