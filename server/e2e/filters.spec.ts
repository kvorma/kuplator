import { expect, type Page, test } from '@playwright/test'
import {
  createTank,
  expectNoDialog,
  gotoPage,
  login,
  openDialog,
  openNewFill,
  pickTank,
  uniqueName,
  waitDialogGone,
  watchMessage,
} from './helpers'

// The lists are filtered in the browser by the selects in the header: one css rule hides the cards (.hcard) and
// rows whose data-tag1 / data-tag2 do not match (LiveFilter, filterCss). The compressor log has its own filter.

// data-<attr> of the visible elements matching selector
const visibleTags = (page: Page, selector: string, attr: string) =>
  page
    .locator(selector)
    .evaluateAll((els, a) => els.filter((e) => e.checkVisibility()).map((e) => e.getAttribute(a)), attr)

const hiddenCount = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) => els.filter((e) => !e.checkVisibility()).length)

// every visible card has the tag (or none at all), and no card is hidden when the value means "all"
async function expectFilteredBy(page: Page, attr: 'data-tag1' | 'data-tag2', value: string) {
  await expect
    .poll(async () => (await visibleTags(page, '.hcard', attr)).every((t) => t === null || t === value))
    .toBe(true)
}
async function expectUnfiltered(page: Page) {
  await expect.poll(() => hiddenCount(page, '.hcard')).toBe(0)
}

test.beforeEach(async ({ page }) => {
  await login(page)
})

test('the tank select filters the fills: a tank with a fill, one without, then all', async ({ page }) => {
  const withFill = uniqueName()
  const without = uniqueName()
  await gotoPage(page, '/tanks')
  await createTank(page, withFill)
  await createTank(page, without)

  // a fill of the first tank, with a note of its own
  const note = `e2e note ${Date.now().toString(36)}`
  const form = await openNewFill(page)
  await openDialog(page, form.getByRole('button', { name: 'Find tank' }))
  await pickTank(page, '#popup', 'own', withFill)
  await expect(form.locator('legend', { hasText: withFill })).toBeVisible()
  await form
    .locator('input[name=hours]')
    .fill(String(Number((await form.locator('input[name=hours]').getAttribute('placeholder')) || 0) + 1))
  await form.locator('textarea[name=notes]').fill(note)
  const messageShown = await watchMessage(page)
  await page.locator('#modal button[type=submit]').click()
  await messageShown()
  await waitDialogGone(page)

  // the fills list with its select: the tanks page, or the fills page where the tanks page has no select
  await gotoPage(page, '/tanks')
  if (!(await page.locator('#select1').isVisible())) await gotoPage(page, '/fills')
  const select = page.locator('#select1')
  const idOf = async (label: string) => (await select.locator('option', { hasText: label }).getAttribute('value'))!
  // the fill button shows the number of fills shown instead of "Fill". The timer is per user and the projects run
  // at the same time as the same user: while another project's fill runs, the timer button (no count) is there
  const fillCount = () =>
    page
      .locator('#timerbutton')
      .evaluate((b) => (b.getAttribute('hx-get')?.includes('op=new') ? 'timer' : b.querySelector('span')?.textContent))
  const expectCount = (n: number) => expect.poll(fillCount).toMatch(new RegExp(`^\\s*(${n}|timer)\\s*$`))
  const id1 = await idOf(withFill)
  await select.selectOption(id1)
  await expectFilteredBy(page, 'data-tag1', id1)
  await expect(page.locator('.hcard', { hasText: note })).toBeVisible()
  await expectCount(1)

  const id2 = await idOf(without)
  await select.selectOption(id2)
  await expectFilteredBy(page, 'data-tag1', id2)
  await expect.poll(async () => (await visibleTags(page, '.hcard', 'data-tag1')).length).toBe(0)
  await expect(page.locator('.nocard').filter({ visible: true })).toContainText('No fills')
  await expectCount(0)

  await select.selectOption('0') // My Tanks: no filter
  await expectUnfiltered(page)
  await expect(page.locator('.hcard', { hasText: note })).toBeVisible()
  const all = (await visibleTags(page, '.hcard', 'data-tag1')).length
  await expectCount(all)
})

test('compressors page: the compressor and service selects filter the service cards', async ({ page }) => {
  await gotoPage(page, '/comps')
  // a compressor that has service cards
  const comp = await page.locator('.hcard[data-tag1]').first().getAttribute('data-tag1')
  expect(comp).toBeTruthy()

  await page.locator('#select1').selectOption(comp!)
  await expectFilteredBy(page, 'data-tag1', comp!)
  expect((await visibleTags(page, '.hcard', 'data-tag1')).length).toBeGreaterThan(0)

  // and a service type that this compressor has
  const service = await page.locator(`.hcard[data-tag1="${comp}"][data-tag2]`).first().getAttribute('data-tag2')
  await page.locator('#select2').selectOption(service!)
  await expectFilteredBy(page, 'data-tag1', comp!)
  await expectFilteredBy(page, 'data-tag2', service!)
  expect((await visibleTags(page, '.hcard', 'data-tag2')).length).toBeGreaterThan(0)

  await page.locator('#select2').selectOption('All')
  await page.locator('#select1').selectOption('0')
  await expectUnfiltered(page)
})

test("ship's log: the boat select filters the log entries", async ({ page }) => {
  // there is no "all boats": every entry belongs to a boat, and the page opens with the first one. The club has
  // one boat for now (the dev DB adds a second, sql/sqlite/40_special.sql); switching is tested when
  // there is more than one
  await gotoPage(page, '/logs')
  const select = page.locator('#select1')
  const boats = await select.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))
  const first = await select.inputValue()
  await expectFilteredBy(page, 'data-tag1', first)
  const firstCount = (await visibleTags(page, '.hcard', 'data-tag1')).length

  const other = boats.find((b) => b !== first)
  if (!other) {
    test.info().annotations.push({ type: 'note', description: 'one boat only: switching not tested' })
    return
  }
  await select.selectOption(other)
  await expectFilteredBy(page, 'data-tag1', other)
  if (firstCount > 0)
    await expect(page.locator(`.hcard[data-tag1="${first}"]`).filter({ visible: true })).toHaveCount(0)

  await select.selectOption(first)
  await expectFilteredBy(page, 'data-tag1', first)
  await expect.poll(async () => (await visibleTags(page, '.hcard', 'data-tag1')).length).toBe(firstCount)
})

// the log's rows (.hrow) carry the compressor id in data-tag2 and are filtered by LiveFilter like the cards.
// "Total: n" is a css counter (table.hrows, app.css), which counts only the rows shown. Its number is in no DOM or
// accessibility API (textContent is empty, the computed content is `counter(hrow)`), so the test checks that the
// footer cell is the counter, and counts the rows shown itself.
test('compressor log: the compressor select filters the rows, the total is their css counter', async ({ page }) => {
  await gotoPage(page, '/stats')
  const rows = 'tr.hrow'
  const comp = await page.locator(`${rows}[data-tag2]`).first().getAttribute('data-tag2')
  expect(comp).toBeTruthy()
  await expect(page.locator('table.hrows #table-total.hrow-total')).toHaveCount(1)
  const visible = () => visibleTags(page, rows, 'data-tag2')

  await page.locator('#select2').selectOption(comp!)
  await expect.poll(async () => (await visible()).every((t) => t === comp)).toBe(true)
  const n = (await visible()).length
  expect(n).toBeGreaterThan(0)

  await page.locator('#select2').selectOption('0') // all compressors
  await expect.poll(() => hiddenCount(page, rows)).toBe(0)

  // a compressor with no rows shows no row (the dev data may have none)
  const ids = await page
    .locator('#select2 option')
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter((v) => v !== '0'))
  const tagged = new Set(await page.locator(rows).evaluateAll((rs) => rs.map((r) => r.getAttribute('data-tag2'))))
  const empty = ids.find((id) => !tagged.has(id))
  if (!empty) {
    test.info().annotations.push({ type: 'note', description: 'every compressor has rows: the empty log not tested' })
    return
  }
  await page.locator('#select2').selectOption(empty)
  await expect(page.locator(rows).filter({ visible: true })).toHaveCount(0)
})

// On phones the Add button of the header is left out: the last item of the second select ("New") opens the add
// dialog instead (SelectStr `launch`, launchFromOptions in local.js). Picking it keeps the earlier choice: the
// filter does not change, and the ship's log does not post it.
for (const [path, button] of [
  ['/comps', 'Service'],
  ['/logs', 'Log Entry'],
] as const) {
  test(`${path}: "New" in the second select opens the add dialog on phones, the Add button elsewhere`, async ({
    page,
  }) => {
    await gotoPage(page, path)
    const select = page.locator('#select2')
    const newItem = select.locator('option', { hasText: 'New' })
    const addButton = page.locator('header').getByRole('button', { name: button })
    if ((await newItem.count()) === 0) {
      await expect(addButton).toBeVisible()
      return
    }
    await expect(addButton).toHaveCount(0)
    // the ship's log posts its select2 choice: "New" must not be posted
    const posted: string[] = []
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('op=select2')) posted.push(r.postData() ?? '')
    })

    // 'All' is not the first item on the ship's log ('Open' is): a reset to the first item would show
    const keep = 'All'
    await select.selectOption(keep)
    // 'All' hides nothing by data-tag2: wait until the filter rule has no data-tag2 part
    const tag2Rule = () =>
      page.locator('style').evaluateAll((ss) => ss.some((s) => s.textContent?.includes('[data-tag2=')))
    await expect.poll(tag2Rule).toBe(false)
    const hidden = await hiddenCount(page, '.hcard') // #select1 (compressor, boat) still filters
    await select.selectOption('New')
    await expect(page.locator('#modal form')).toBeVisible()
    await expect(select).toHaveValue(keep)

    await page.locator('#modal').getByRole('button', { name: 'Cancel' }).click()
    await waitDialogGone(page)
    await expectNoDialog(page)
    await expect(select).toHaveValue(keep)
    expect(await tag2Rule()).toBe(false)
    expect(await hiddenCount(page, '.hcard')).toBe(hidden)
    // one post for 'All', none for "New" (without the trigger filter htmx posts the restored 'All' again)
    expect(posted.filter((body) => body.includes('New'))).toEqual([])
    if (path === '/logs') expect(posted.length).toBe(1)
  })
}
