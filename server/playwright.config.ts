// End-to-end tests (e2e/), on a database of their own: each local run makes e2e/e2e.db anew (schema, seed and fake
// data, ../sql/sqlite/create_db.sh), so tests may create data freely. Logins use the seed users with the password
// E2E_PW (the demo user DEMO_PW) from the env, never in the tests.
//
// The run starts its own servers (webServer below), so `bun run dev` is not needed and mail never goes to the
// real SMTP account of the env:
//   - Mailpit, the local mail catcher (brew install mailpit): accepts all mail, delivers none. The tests read
//     the mails from its API, http://localhost:8025 is its inbox.
//   - the app on port 4001, sending mail to Mailpit. All tests run against it.
//   - the app on port 4002 with a closed mail port: "mail service is unavailable" (e2e/email.spec.ts).
// A server already listening on one of these ports is used as it is, with its own database: set E2E_DB_FILE to
// that database, so the tests that read the database read the same one. E2E_URL runs the tests against a VM site
// instead, and starts no servers (README, "Against a VM site").
// The app servers send the CSP of the sites (nginx/dev), which the dev server does not.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// The env (E2E_PW, KUPLERO_SECRET, E2E_DB_SSH, ...) comes from the site files of the laptop:
// the e2e scripts run under `dotenvx run -f ../sites/.env.local -f ../sites/.env.common`, which decrypts and
// expands them. The servers below inherit it.

export const ports = { app: 4001, noMail: 4002, mailpit: 8025, smtp: 1025 }

// The run's database, made once in the main process. The workers load this file too: they find E2E_DB_FILE in the
// env they inherit, and make nothing.
if (!process.env.E2E_URL && !process.env.E2E_DB_FILE) {
  const file = resolve('e2e/e2e.db')
  execFileSync('../sql/sqlite/create_db.sh', ['--replace', file], { stdio: ['ignore', 'ignore', 'inherit'] })
  process.env.E2E_DB_FILE = file
}

// The Content-Security-Policy the sites' nginx sends (kept equal to it: the ops repo's sync checks): the app servers
// below send it too (pageCsp in src/config.ts), so a handler the sites would block (an inline onclick) fails here too
const csp = readFileSync('e2e/csp.txt', 'utf8').trim()
if (!csp) throw new Error('no Content-Security-Policy in e2e/csp.txt')

const app = (port: number, smtpPort: number) => ({
  command: 'bun src/index.ts',
  // these win over the inherited env
  env: {
    PORT: String(port),
    NODE_ENV: 'development',
    LOGLEVEL: '3',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtpPort),
    CSP: csp,
    DEMO_USER: 'demo@kupla.org',
    DB_FILE: process.env.E2E_DB_FILE ?? '',
  },
  url: `http://localhost:${port}/login`,
  reuseExistingServer: true,
  timeout: 30_000,
})

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/results',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'e2e/report', open: 'never' }]],
  // against a VM site nothing local: its Mailpit comes through a tunnel to the same port
  webServer: process.env.E2E_URL
    ? []
    : [
        {
          command: `mailpit --smtp 127.0.0.1:${ports.smtp} --listen 127.0.0.1:${ports.mailpit} --smtp-auth-accept-any --smtp-auth-allow-insecure --max 500`,
          url: `http://127.0.0.1:${ports.mailpit}/api/v1/info`,
          reuseExistingServer: true,
        },
        app(ports.app, ports.smtp),
        app(ports.noMail, 9), // nothing listens on port 9
      ],
  use: {
    baseURL: process.env.E2E_URL ?? `http://localhost:${ports.app}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Chromium on a laptop, WebKit (Safari's engine) on a phone and a tablet:
  // the device class decides the layout (side bar or bottom bar, modal or full screen dialog)
  // motd-live: a message of the day that shows would pop up over the other tests, so it runs after them, once
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /motd-live/ },
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] }, testIgnore: /motd-live/ },
    { name: 'ipad-webkit', use: { ...devices['iPad (gen 11)'] }, testIgnore: /motd-live/ },
    {
      name: 'motd-live',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /motd-live/,
      dependencies: ['desktop-chromium', 'iphone-webkit', 'ipad-webkit'],
    },
  ],
})
