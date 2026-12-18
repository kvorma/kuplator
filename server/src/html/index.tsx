import { ID, sel } from '@/dom'
import { App, Html, Main } from '@/html/page'
import type { LargeDevicePages, MobilePages } from '@/htmx/config'
import { tabUrl, type GetEpName } from '@/htmx/ctrl/urls'
import type { PubEP } from '@/htmx/ctrl/hxPublic'
import { errorPageResponse, pageResponse } from '@/htmx/lib/response'
import type { Session } from '@/srvs/session'
import { RequestPasswdPage } from '@/htmx/public/resetPasswd'
import { LoginPage } from '@/htmx/public/login'
import { AboutPage } from '@/htmx/public/about'
import { SignupPage } from '@/htmx/public/signup'

export interface PageProps {
  readonly ses: Session
  readonly tabs: typeof MobilePages | typeof LargeDevicePages | []
  readonly page: GetEpName
}

// Builds basic page structure and swaps empty main with content

export function hxAuthFullPage(page: GetEpName, ses: Session) {
  const html = (
    <Html ses={ses}>
      <App ses={ses} tabs={[]} page={page}>
        <Main
          hx-get={tabUrl(page)}
          hx-trigger="load delay:100ms"
          hx-target={sel(ID.main)}
          hx-swap="outerHTML"
          hx-indicator={sel(ID.spinner)}
        >
          Loading..
        </Main>
      </App>
    </Html>
  ) as string

  ses.onReload()
  return pageResponse(html)
}

// returns one of the public side pages

export function hxPubFullPage(page: PubEP) {
  let html: JSX.Element
  switch (page) {
    case 'login':
      html = (<LoginPage />) as string
      break
    case 'reset':
      html = (<RequestPasswdPage />) as string
      break
    case 'signup':
      html = (<SignupPage />) as string
      break
    case 'about':
      html = (<AboutPage />) as string
      break
    default:
      return errorPageResponse(404)
  }
  return pageResponse(html)
}
