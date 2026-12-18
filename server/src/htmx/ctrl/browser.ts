import { ID } from '@/dom'
import { auth, logger, motds } from '@/main'
import type { PostProps } from '../types'
import { hdr, hxOk } from '@/htmx/lib/result'
import { toInt } from '@/db/validation'
import { toTheme } from '@/types'
import { getUA, parseClientHints } from '@/lib/utils'
import type { PageOps } from './ops'

// Reports from the browser (see <body> in html/page.tsx and public/js/local.js)

export const browserOps = {
  get: {},
  post: {
    resize: windowResized, //   window width on load, resize and rotation
    theme: themeChanged, //     OS switched between dark and light
    motd: motdClosed, //        User closed motd snackbar
  },
} satisfies PageOps

// reload the page if the new width changes the device class (mobile / tablet / large)

function windowResized({ req, ses, form }: PostProps) {
  const width = toInt(form.get('width'))
  if (!width) return hxOk()

  const changed = ses.setDeviceWidth(width)
  const clientHints = parseClientHints(req.headers)
  const userAgent = getUA(req.headers.get('user-agent'), clientHints)

  if (userAgent) void auth.saveDeviceInfo(ses, userAgent)
  return changed ? hxOk('', hdr.reload) : hxOk()
}

function themeChanged({ ses, form }: PostProps) {
  const theme = toTheme(form.get('theme'))
  if (!theme) return hxOk()

  logger.debug('Received theme update', theme)
  ses.updateTheme(theme)
  return hxOk('', hdr.data(ID.themeHub, ses.bg))
}

function motdClosed({ ses }: PostProps) {
  motds.markSeen(ses)
  return hxOk()
}
