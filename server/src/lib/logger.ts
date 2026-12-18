import { Logger } from 'tslog'

// The app logger. Its own module so that low level code (config.ts, db/validation.ts) can log without importing
// main.ts, which imports nearly everything. main.ts re-exports it, so `import { logger } from '@/main'` works too.

export const logger = new Logger({
  minLevel: Number(process.env.LOGLEVEL ?? '3'),
  mask: { keys: ['current-password', 'new-password', 'password', 'pwHash', 'kupla'] },
})
