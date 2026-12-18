import { expect, test } from '@playwright/test'

// The public pages: no login needed

test('an unknown visitor is sent to the login page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('group', { name: 'Kuplator Sign In' })).toBeVisible()
})

test('a wrong password shows the error snackbar and stays on the login page', async ({ page }) => {
  await page.goto('/login')
  await page.locator('input[name=username]').fill('nobody@tes.ti')
  await page.locator('input[name="current-password"]').fill('not the password')
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page.locator('#sb-error')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.locator('#appbar')).toHaveCount(0)
})

test('the public pages link to each other', async ({ page }) => {
  await page.goto('/login')
  for (const [link, path] of [
    ['About', '/about'],
    ['Sign Up', '/signup'],
    ['Forgot Password?', '/reset'],
    ['Login', '/login'],
  ]) {
    await page.getByRole('link', { name: link, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
  }
})

// DEMO_USER is set in the app servers of playwright.config.ts; a VM site has its own env
test('the Demo button signs in without a password, as the read-only demo user', async ({ page }) => {
  test.skip(!!process.env.E2E_URL, 'depends on DEMO_USER of the site')
  await page.goto('/login')
  await page.getByRole('button', { name: 'Demo' }).click()
  await expect(page.locator('#appbar')).toBeVisible()
  await expect(page.locator('#sb-motd')).toContainText('This is a demo account') // sent to the role demo only
})
