import { expect, test } from '@playwright/test'
import { dateInput, gotoPage, login, postFromPage, users } from './helpers'

// The lists are read from the database at each request (src/srvs/view.ts), so a write shows in every view that
// joins the changed row, not only in the list the form belongs to.

test('a filter change shows on the compressor card', async ({ page }) => {
  // the card shows the one latest filter change: the projects would see each other's
  test.skip(test.info().project.name !== 'desktop-chromium', 'once is enough')

  await login(page, users.admin)
  await gotoPage(page, '/comps')
  const comp = page.locator('li.rcard').first()
  const hours = /(\d+)h/.exec((await comp.textContent()) ?? '')?.[1]
  const compressor = await page.locator('#select1 option').nth(1).getAttribute('value')
  expect(hours && compressor).toBeTruthy()

  const form = { id: '0', compressor: compressor!, service: 'filter', hours: hours!, interval: '50', notes: 'e2e' }
  expect(await postFromPage(page, '/htmx/auth/comps?op=work', form)).toBeLessThan(400)

  await gotoPage(page, '/comps')
  await expect(comp).toContainText(`filter ${hours}h`)
  await expect(comp).toContainText(dateInput(new Date()))
})
