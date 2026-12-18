// Misc library utilities

import { emptyUA, type UserAgent } from '@/types'
import { isNullish, isNumber, isString } from 'remeda'
import Bowser from 'bowser'

// regex used to enforce password and email field
// https://uibakery.io/regex-library/password
// Has minimum 8 characters in length.Adjust it by modifying { 8, }
// At least one uppercase English letter.You can remove this condition by removing(?=.*? [A - Z])
// At least one lowercase English letter.You can remove this condition by removing(?=.*? [a - z])
// At least one digit.You can remove this condition by removing(?=.*? [0 - 9])
// At least one special character, You can remove this condition by removing(?=.*? [# ? !@$ %^&* -])

// pwRegex: /^(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])(?=.*?[#?!@$%^&*-]).{8,30}$/

const UUIDRegex = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

export const isUUID = (uuid: string): boolean => {
  return UUIDRegex.test(uuid.toLowerCase())
}

// https://a-tokyo.medium.com/first-and-last-name-validation-for-forms-and-databases-d3edf29ad29d

// const nameRegex = /^[a-zA-Z\xC0-\uFFFF]+([ \-']{0,1}[a-zA-Z\xC0-\uFFFF]+){0,2}[.]{0,1}$

export function photoPath(name: string) {
  return '/photos/' + name.slice(0, 2) + '/' + name
}

// output dates is compact format: fmtDate(.., 'YYYY-MM-DD') -> 2025-1212

export const fmtDate = (d: Date | number | undefined | null, format: string = 'YYYY-MM-DD hh:mm') => {
  if (isNullish(d)) return 'time not set'

  const date = isNumber(d) ? new Date(d) : d
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const ye = date.getFullYear()
  const year = String(ye)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')

  return format
    .replace('YYYY', year)
    .replace('yy', String(ye - 2000))
    .replace('MM', month)
    .replace('DD', day)
    .replace('hh', hours)
    .replace('mm', minutes)
}

// timer counting minutes -> 1h40m05 -> 100:05

export const fmtTimer = (ms: number) => {
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const parseDateTime = (date: unknown, time: unknown): Date | undefined => {
  if (!(isString(date) && isString(time))) return undefined
  const ms = Date.parse(date + ' ' + time)
  if (Number.isNaN(ms)) return undefined
  return new Date(ms)
}

// HTML escaping. kitajs escapes attribute values but NOT children:
//   <td>{e`${tank.label}`}</td>          text from users / the db as a child: wrap in e`` or f()
//   <b>{e`${log.ship} - ${log.route}`}</b>  several values and text in one
//   <input value={tank.label} />          attribute: pass as is (e`` here would escape twice)
// e`` escapes the whole result, the literal text too. It is a tagged template like kitajs's own e, so
// `kita-html check` takes it as escaped, but a null or undefined value gives '' (kitajs's e: 'null').
// f() escapes one value and gives a placeholder for an empty one.
// The text props of shared components (label, title, name, tip) are typed JSX.Element, which kitajs trusts:
// pass text from the code, or user text escaped with e``.

export const e = (strings: TemplateStringsArray, ...values: unknown[]): string => {
  let res = strings[0] ?? ''
  for (let i = 0; i < values.length; i++) res += String(values[i] ?? '') + (strings[i + 1] ?? '')
  return Bun.escapeHTML(res)
}

export const f = (text: string | number | boolean | undefined | null, empty = '(not set)'): string =>
  isNullish(text) || text === '' ? empty : Bun.escapeHTML(text)

// tank name in fill lists: a fill of a deleted tank stays in the record, marked as such (escaped like e``)

export const tankName = (label: string, deleted: boolean): string => e`${label}${deleted ? ' (deleted)' : ''}`

export function getUA(ua: unknown, ch: Bowser.ClientHints | undefined): UserAgent {
  if (!isString(ua)) return { ...emptyUA }
  const res = Bowser.parse(ua, ch)
  // console.log('raw:    ', ua)
  // console.log('bowser: ', res)
  // console.log('hints:  ', ch)
  return {
    browser: res.browser.name ?? 'undefined',
    version: res.browser.version ?? 'undefined',
    cpu: res.engine.name ?? 'undefined',
    device: res.platform.vendor ?? 'undefined',
    model: res.platform.model ?? 'undefined',
    os: res.os.name ?? 'undefined',
    type: res.platform.type ?? 'undefined',
  }
}
/* google proposed pre-parsing for Bowser */
export function parseClientHints(headers: Headers): Bowser.ClientHints | undefined {
  const secChUa = headers.get('sec-ch-ua')
  const secChPlatform = headers.get('sec-ch-ua-platform')
  const secChMobile = headers.get('sec-ch-ua-mobile')

  // Safari and Firefox do not send Sec-CH-UA headers
  if (!secChUa && !secChPlatform && !secChMobile) {
    return undefined
  }

  // Parse '"Chromium";v="131", "Google Chrome";v="131"' into Bowser's format
  const brands = secChUa
    ? Array.from(secChUa.matchAll(/"([^"]+)";v="([^"]+)"/g)).map(([, brand, version]) => ({
        brand: brand ?? '',
        version: version ?? '',
      }))
    : undefined

  return {
    brands,
    mobile: secChMobile === '?1',
    platform: secChPlatform?.replaceAll('"', ''),
    platformVersion: headers.get('sec-ch-ua-platform-version')?.replaceAll('"', ''),
    architecture: headers.get('sec-ch-ua-arch')?.replaceAll('"', ''),
    model: headers.get('sec-ch-ua-model')?.replaceAll('"', ''),
  }
}

/*
IPAD:  Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15
MacOS:  Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Safari/605.1.15
Chrome:  Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36A
Brave:  Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36
FireFox:  Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:159.0) Gecko/20100101 Firefox/159.0
*/
