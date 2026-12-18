// Responses: only the dispatchers (ctrl/hxGet.ts, hxPost.ts, hxPublic.ts), index.ts and the full pages use this.
// Handlers return an HxResult (htmx/lib/result.ts) instead.

import { Page404 } from '@/html/404'
import { Page410 } from '@/htmx/public/components'
import type { BunFormData, HxResult } from '@/htmx/types'
import { hdr } from '@/htmx/lib/result'
import { pageCsp } from '@/config'
import { logger } from '@/lib/logger'

//#### Request -> form data

// A POST without a body (no content-type, e.g. a plain delete or logout) is an empty form.
// A body that cannot be parsed gives undefined: the client's mistake, answered with 400 'form'.

export async function readForm(req: Bun.BunRequest): Promise<BunFormData | undefined> {
  if (!req.headers.get('content-type')) return new FormData() as BunFormData
  try {
    return await req.formData()
  } catch {
    return undefined
  }
}

//#### Result -> Response

export function toResponse(result: HxResult): Response {
  if (!result.ok) {
    // an error without a message (hxFieldErr) is shown by its own headers, not in the snackbar
    // the snackbar's sub tells local.js what to do after it: log out, reload the page, or nothing
    const sub = result.fatal ? 'logout' : result.code === 'reload' ? 'reload' : 'error'
    const headers = [...(result.headers ?? []), hdr.noswap]
    if (result.msg) headers.push(hdr.error(result.msg, sub, result.status))
    return respond(null, result.status, headers)
  }

  const html = ((result.main as string | undefined) ?? '') + ((result.partial as string | undefined) ?? '') || null
  const status = result.status ?? (html ? 200 : 204)
  const headers = [...(result.headers ?? [])]
  if (result.msg) headers.push(hdr.message(result.msg, 'note', status))
  if (!html && status > 201) headers.push(hdr.noswap)

  return respond(html, status, headers)
}

// JSON with every non-ASCII character as a \u escape: a header is not UTF-8 (Headers.set throws on a character
// above U+00FF, and reads the rest as Latin-1). Used for the merged HX-Trigger in respond().
const asciiJson = (data: object) =>
  JSON.stringify(data).replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

// A response can carry only one HX-Trigger header, so several triggers (message + data)
// are merged into one JSON object, written with the non-ASCII escaped (asciiJson).

function respond(html: string | null, status: number, headers: string[][]): Response {
  const triggers = headers.filter(([name]) => name === 'HX-Trigger').map(([, json]) => JSON.parse(json ?? '{}'))
  const head = new Headers(headers.filter(([name]) => name !== 'HX-Trigger') as [string, string][])
  if (triggers.length > 0) head.set('HX-Trigger', asciiJson(Object.assign({}, ...triggers)))

  if (logger.isLevelEnabled('SILLY'))
    logger.silly('-->', html ? html.replace(/<head>.*<\/head>/, '').slice(0, 500) : null, '<--')
  logger.trace('-->Headers:', status, Object.fromEntries(head.entries()))
  return new Response(html, { headers: head, status })
}

//#### Full pages (first page load, email links)

// with the CSP when one is set (the e2e servers, see pageCsp in config.ts)
const pageHeaders = (): Record<string, string> =>
  pageCsp ? { 'content-type': 'text/html', 'content-security-policy': pageCsp } : { 'content-type': 'text/html' }

export function pageResponse(html: string, status = 200) {
  return new Response(html, { headers: pageHeaders(), status })
}

// 404: unknown page or link, 410: an email link that has expired or was already used

export function errorPageResponse(status: 404 | 410) {
  const html = status === 410 ? Page410() : <Page404 />
  return new Response(html as string, { headers: pageHeaders(), status })
}
