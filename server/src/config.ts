import { toInt, toString } from './db/validation'

// Bun.env, not process.env: bun build replaces process.env.NODE_ENV with a constant ("production" with
// --production), so the NODE_ENV of the site would not count in a built server
const NODE_ENV = Bun.env.NODE_ENV
const DEV = NODE_ENV === 'development'
const SessionKeksi = 'Kuplator-ses'
const Minutes = 60
const Hours = 60 * Minutes
const Days = 24 * Hours

// Settings: from env or constants here, fixed until a restart

export const Config = {
  // access cookie (http secure) lifetime -> session lifetime
  atokenExpiry: 7 * Days, // seconds

  // Server port and socket
  port: toInt(process.env.PORT),
  socket: process.env.SOCKET,

  // email of the demo account that the Demo button of the login page opens without a password (none: no button).
  // Demo accounts, this one too, can always log in with their password.
  demoUser: toString(process.env.DEMO_USER ?? '', 'email', true),

  // in development mode
  devMode: DEV,

  // log level: 0-3: silly, trace, debug, info. SIGUSR1 switches it while the server runs (main.ts)
  logLevel: toInt(process.env.LOGLEVEL) ?? (DEV ? 1 : 3),

  // where to send validation emails:
  // 'ethereal': nodemailer test service
  // 'user': production mode - send to address provided by user
  // 'email@addre.ss': send to fixed address
  emailMode: 'user' as string,

  // URL address part for validation links
  serviceUrl: process.env.WEB ?? '',

  // lifetime of email links: time to confirm a signup or to reset a password
  linkExpiry: 1 * Hours, // seconds

  // web files live here
  baseDir: process.env.RELEASE_DIR ?? '/opt/kuplator/local',
} as const

// secrets from .env files. Changing needs restarting app

export const Secret = {
  // "secret" to pass register form
  kupleroSecret: process.env.KUPLERO_SECRET ?? '',

  // for emailer

  smtpHost: process.env.SMTP_HOST ?? '',
  // 587 with STARTTLS; in dev 1025 for Mailpit, the local mail catcher (docker compose --profile dev)
  smtpPort: toInt(process.env.SMTP_PORT) ?? 587,
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  // the sender of the app's mail; the SMTP server may require its own account's address
  mailFrom: process.env.MAIL_FROM ?? '',

  // Session cookie name. Production requires HTTPS connection
  sessionKeksi: Config.devMode ? SessionKeksi : '__Host-' + SessionKeksi,
}

// The SQLite database file
export const dbFile = process.env.DB_FILE ?? ''

// Content-Security-Policy for the full pages, from env, only for the e2e servers (playwright.config.ts reads it
// from nginx/dev). On the sites nginx adds it, and the dev server sends none.
export const pageCsp = process.env.CSP ?? ''
