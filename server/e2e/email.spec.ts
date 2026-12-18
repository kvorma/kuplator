import { type Browser, expect, type Page, test } from '@playwright/test'
import { ports } from '../playwright.config'
import { login } from './helpers'
import { mailCount, needDb, needMail, newUser, remote, sql, waitForMail } from './mail'

// Signup and password reset with their email links. The mail goes to Mailpit (playwright.config.ts), never to
// the real SMTP account. Each test makes its own user: the seed users' passwords are never changed.
// Against a VM site (E2E_URL) they need its DB and Mailpit (mail.ts) and its signup secret, E2E_KUPLERO_SECRET.

type User = ReturnType<typeof newUser>

needDb()
needMail()

function kuplaSecret() {
  const key = remote ? 'E2E_KUPLERO_SECRET' : 'KUPLERO_SECRET'
  const s = process.env[key]
  if (!s)
    throw new Error(
      `${key} (the signup secret of the site) is not set: run through \`bun run e2e\` (../sites/.env.local, .env.common)`
    )
  return s
}

async function requestSignup(page: Page, u: User) {
  await page.goto('/signup')
  await page.locator('input[name=name]').fill(u.name)
  await page.locator('input[name=email]').fill(u.email)
  await page.locator('input[name="new-password"]').fill(u.password)
  await page.locator('input[name=kupla]').fill(kuplaSecret())
  await page.getByRole('button', { name: 'Request' }).click()
}

// a confirmed account, through the real signup mail
async function signUp(page: Page, u: User) {
  await requestSignup(page, u)
  await expect(page.getByText('Account created')).toBeVisible()
  const mail = await waitForMail(u.email)
  expect(mail.subject).toContain('activation')
  expect(mail.path).toContain('op=confirm')
  await page.goto(mail.path)
  await expect(page.getByText('Welcome to Kuplator!')).toBeVisible()
  return mail.path
}

async function requestReset(page: Page, email: string) {
  await page.goto('/reset')
  await page.locator('input[name=email]').fill(email)
  await page.getByRole('button', { name: 'Request' }).click()
}

async function loginFails(page: Page, email: string, pw: string) {
  await page.goto('/login')
  await page.locator('input[name=username]').fill(email)
  await page.locator('input[name="current-password"]').fill(pw)
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page.locator('#sb-error')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
}

const newPage = async (browser: Browser) => (await browser.newContext()).newPage()

test.describe('signup', () => {
  test('the mailed link activates the account, and the new user can log in', async ({ page }) => {
    const u = newUser()
    // before the link: the account exists but can't log in
    await requestSignup(page, u)
    await expect(page.getByText('Account created')).toBeVisible()
    await loginFails(page, u.email, u.password)

    const mail = await waitForMail(u.email)
    await page.goto(mail.path)
    await expect(page.getByText('Welcome to Kuplator!')).toBeVisible()
    await login(page, u.email, u.password)
  })

  test('a used link is not found, an expired one is gone', async ({ page }) => {
    const used = await signUp(page, newUser())
    const res = await page.goto(used)
    expect(res?.status()).toBe(404)

    const u = newUser()
    await requestSignup(page, u)
    await expect(page.getByText('Account created')).toBeVisible()
    const mail = await waitForMail(u.email)
    const secret = mail.path.match(/deep\/([0-9a-f-]+)/)![1]
    await sql(`update validations set expires_at = (unixepoch() - 60) * 1000 where secret = ?`, [secret])
    const expired = await page.goto(mail.path)
    expect(expired?.status()).toBe(410)
    await loginFails(page, u.email, u.password) // still not activated
  })

  test('a wrong signup secret is refused before anything is checked or sent', async ({ page }) => {
    const u = newUser()
    await page.goto('/signup')
    await page.locator('input[name=name]').fill(u.name)
    await page.locator('input[name=email]').fill(u.email)
    await page.locator('input[name="new-password"]').fill(u.password)
    await page.locator('input[name=kupla]').fill('not the secret')
    const answer = page.waitForResponse((r) => r.url().includes('op=signup'))
    await page.getByRole('button', { name: 'Request' }).click()
    expect((await answer).status()).toBe(400)
    // hxFieldErr: marked on the secret field, not in the snackbar
    const kupla = page.locator('input[name=kupla]')
    await expect.poll(() => kupla.evaluate((i: HTMLInputElement) => i.validationMessage)).toBe('bad secret given')
    await expect(page.locator('#sb-error')).toBeHidden()
    await page.waitForTimeout(500)
    expect(await mailCount(u.email)).toBe(0)
  })
})

test.describe('password reset', () => {
  test('the mailed link sets a new password and ends the sessions signed in before', async ({ page, browser }) => {
    const u = newUser()
    await signUp(page, u)

    // a session of the user elsewhere, signed in before the reset
    const other = await newPage(browser)
    await login(other, u.email, u.password)

    await requestReset(page, u.email)
    await expect(page.getByText('Check your email')).toBeVisible()
    const mail = await waitForMail(u.email) // the newest: the reset mail, not the activation
    expect(mail.path).toContain('op=reset')
    await page.goto(mail.path)
    const newPw = `${u.password}-new`
    await page.locator('input[name="new-password"]').fill(newPw)
    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.getByText('Password changed')).toBeVisible()

    await loginFails(page, u.email, u.password)
    await login(page, u.email, newPw)

    // the other session is gone: the app sends it to the login page
    await other.goto('/tanks')
    await expect(other).toHaveURL(/\/login$/)
    await other.context().close()

    // and the link works only once
    expect((await page.goto(mail.path))?.status()).toBe(404)
  })

  test('an unknown address gets the same answer, and no mail', async ({ page }) => {
    const { email } = newUser()
    await requestReset(page, email)
    await expect(page.getByText('Check your email')).toBeVisible()
    await expect(page.getByText(`If ${email} is registered`)).toBeVisible()
    await page.waitForTimeout(1000)
    expect(await mailCount(email)).toBe(0)
  })
})

test.describe('mail service down', () => {
  // the app on ports.noMail sends to a closed port: its check before storing anything fails
  test.use({ baseURL: `http://localhost:${ports.noMail}` })
  test.skip(remote, 'tests the local app on ports.noMail, not the site')

  test('signup and reset say so, and no account is stored', async ({ page }) => {
    const u = newUser()
    await requestSignup(page, u)
    await expect(page.locator('#sb-error')).toBeVisible()
    await expect(page.locator('#sb-error')).toContainText('mail service is unavailable')
    expect(await sql('select id from kupleros where email = ?', [u.email])).toHaveLength(0)

    await requestReset(page, u.email)
    await expect(page.locator('#sb-error')).toContainText('mail service is unavailable')
  })
})

// The real SMTP account: opt-in, about one mail a run. Requests a reset link (harmless: it expires unused)
// for E2E_SMTP_TO, the address of an account in the dev DB whose mailbox you read, on a server that sends
// with the real SMTP settings (your `bun run dev`: E2E_SMTP_URL, default http://localhost:4000).
// Run: E2E_SMTP=1 E2E_SMTP_TO=you@example.org bun run e2e e2e/email.spec.ts --grep @smtp --project desktop-chromium
test('@smtp the real mail service sends a reset link', async ({ page }) => {
  test.skip(!process.env.E2E_SMTP, 'opt-in: set E2E_SMTP=1 and E2E_SMTP_TO')
  const to = process.env.E2E_SMTP_TO
  expect(to, 'E2E_SMTP_TO').toBeTruthy()
  await page.goto(`${process.env.E2E_SMTP_URL ?? 'http://localhost:4000'}/reset`)
  await page.locator('input[name=email]').fill(to!)
  await page.getByRole('button', { name: 'Request' }).click()
  // the service check (login to the SMTP server) passed; the mail itself: look in the mailbox
  await expect(page.getByText('Check your email')).toBeVisible()
  await expect(page.locator('#sb-error')).toBeHidden()
})
