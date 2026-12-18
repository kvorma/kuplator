import { connectDb } from '@/db/connect'
import { Auth } from '@/srvs/auth'
import { Views } from './srvs/views'
import { heapStats } from 'bun:jsc'
import { Config, Secret } from './config'
import { logger } from '@/lib/logger'
import { Motd } from './srvs/motd'

export let auth: Auth
export let db: ReturnType<typeof connectDb> // db.$client: the bun:sqlite Database
export let views: Views
export let motds: Motd

const title = process.env.TITLE
export const PageTitle = 'Kuplator' + (title ? `-${title}` : '')

// runID: unique over the process lifetime. Every full page carries it in <body data-run>, local.js sends it back
// in the X-Run-Id header, and hxGet / hxPost reload a page that was rendered by an earlier server process.
export const runID = crypto.randomUUID().slice(24)
export const RunIdHeader = 'X-Run-Id'
export const isStalePage = (req: Request) => req.headers.get(RunIdHeader) !== runID

export { logger } // lib/logger.ts

const logStats = () => {
  logger.info('RSS:   ', Math.round(process.memoryUsage.rss() / 1024 / 1024), 'MB')
  logger.info('Heap:  ', heapStats().heapSize)
  logger.info('Count: ', heapStats().objectTypeCounts.Promise)
}

// SIGUSR1: debug logging on and off without a restart, which would lose the UI state and the ongoing fills.
// When the configured level already shows debug lines (dev), it switches to info instead.

const [DEBUG, INFO] = [2, 3]

const toggleLogLevel = () => {
  const other = Config.logLevel > DEBUG ? DEBUG : INFO
  const level = logger.settings.minLevel === Config.logLevel ? other : Config.logLevel
  logger.setMinLevel(level)
  logger.info(`SIGUSR1: log level ${level}`)
}

// Startup: runs before the server starts to listen (index.ts)

export const startUp = async () => {
  logger.setMinLevel(Config.logLevel)
  // without it the links in the mails would have no address
  if (!Config.serviceUrl) throw new Error('WEB, the public address of the site, is not set')
  db = connectDb()
  logger.debug('Session cookie name set to:', Secret.sessionKeksi)
  auth = new Auth()
  await auth.loadSessions()
  views = new Views()
  await views.reload()
  motds = new Motd()
  await motds.reload()

  // Send signals to the server process only (`bun run loglevel` / `bun run stop`, or kill <pid>), not
  // with `pkill bun`: `bun run dev` is a second bun process, the parent of the server. It has no
  // SIGUSR1 handler, so that signal kills it and the server carries on in the background; and it
  // passes SIGTERM / SIGINT on to the server, which then gets them twice.

  process.on('SIGUSR1', toggleLogLevel)

  Bun.cron('5 * * * *', hourly)

  logStats()
}

// Shutdown signals need the server, so they are set after serve() (index.ts)

export const handleSignals = (server: Bun.Server<undefined>) => {
  process.on('SIGTERM', () => shutDown('SIGTERM', server))
  process.on('SIGINT', () => shutDown('SIGINT', server))
}

// Server shutdown, try to protect against repeated signals

let signalReceived = 1

export const shutDown = async (signal: string, server: Bun.Server<undefined>) => {
  const die = async () => {
    console.log(`Received ${signal}, stopping services and draining connections`)
    await server.stop()
    process.exit(0)
  }
  if (signalReceived > 0) {
    signalReceived--
    await die()
  }
}

// Bun.cron job

// Each step runs on its own: a failure is logged and the next step still runs.

const step = async (name: string, fn: () => Promise<unknown>) => {
  try {
    await fn()
  } catch (err) {
    logger.error(`hourly: ${name} failed:`, err)
  }
}

export const hourly = async () => {
  await step('delete expired users', () => views.deleteExpired())
  await step('refresh caches', () => views.reload())
  await step('refresh motds', () => motds.reload())
  await step('expire sessions', () => auth.expireTokens())
  await step('session cleanup', () => auth.hourly())
  logStats()
}
