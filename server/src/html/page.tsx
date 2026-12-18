// Various components to build full page

import { ID, sel } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'
import { QuickModalPortal } from '@/dialogs/popup'
import { SnackBar } from '@/html/snackbar'
import { Dialogs } from '../dialogs'
import { Header } from './topbar'
import { DynamicAppBar } from './appbar'
import type { PageProps } from '@/html'
import type { Session } from '@/srvs/session'
import type { BeerSizes } from '@/htmx/types'
import { apiPost } from '@/htmx/ctrl/urls'
import { PageTitle, runID } from '@/main'

export const doctype = '<!doctype html>'

// js and css urls carry the run id: a new server process (a deploy) gives new urls, so browsers
// don't keep using cached old files with the new pages. nginx caches these urls for good (nginx/kuplator).

const v = (path: string) => `${path}?v=${runID}`

export function Head() {
  return (
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="color-scheme" content="light dark" />
      <meta name="htmx-config" content='requestClass:"spinner"' />
      <meta name="htmx-config" content="transitions:true" />
      <title>{PageTitle}</title>
      <link rel="manifest" href="/public/manifest.json" />
      <link rel="apple-touch-icon" type="image/webp" href="/public/icons/ios.webp" />
      <link rel="icon" type="image/png" href="/public/icons/favicon.png" />
      <script src={v('/public/js/htmx.min.js')}></script>
      <script src={v('/public/js/hx-live.min.js')}></script>
      {/* oxfmt-ignore */}
      <style>
        {`@layer beer-fix, beer, app;
        @import url("${v('/public/css/beer.min.css')}") layer(beer);
        @import url("${v('/public/css/index.css')}") layer(app);
        @import url("${v('/public/css/colors.css')}") layer(app);
        @import url("${v('/public/css/animations.css')}") layer(app);
        @import url("${v('/public/css/glass.css')}") layer(app);
        @import url("${v('/public/css/app.css')}") layer(app);
        @import url("${v('/public/css/important.css')}") layer(beer-fix);`}
      </style>
      <script type="module" src={v('/public/js/beer.min.js')}></script>
      <script src={v('/public/js/local.js')}></script>
    </head>
  )
}

// Returns full web page - authorized users

export function Html({ ses, children }: PropsWithChildren<{ ses: Session }>) {
  const prefs = ses.user.prefs
  const cssVars = `--blurvalue: ${ses.bg.blur}px; --refraction: 0.${ses.bg.alpha}; --bg-url: url(${ses.bg.url ?? ''});`
  return (
    doctype +
    (
      <html lang="en" style={cssVars}>
        <Head />
        <body
          class={`${ses.dev.cs} surface-variant`}
          data-nav={ses.isLarge ? 'side' : 'bottom'}
          data-dev={ses.dev.class}
          data-run={runID}
          hx-trigger="load, resize from:window delay:200ms"
          hx-vals="js:{width: window.innerWidth}"
          hx-post={apiPost('browser', 'resize')}
          hx-on={`load -> onPageLoad('${prefs.modes.theme}', '${sel(ID.themeAuto)}', '${apiPost('browser', 'theme')}');`}
        >
          {children}
          <Dialogs ses={ses} />
          <QuickModalPortal isMobile={ses.isMobile} />
          <SnackBar />
        </body>
      </html>
    )
  )
}

// Full web page for unauthorized requests

export function HtmlU({ children }: PropsWithChildren) {
  return (
    doctype +
    (
      <html lang="en">
        <Head />
        <body class="public" hx-on={`load -> onPageLoad('auto', '', '');`}>
          {children}
        </body>
      </html>
    )
  )
}

// skeleton page for 404's etc.

export function HtmlE({ title, children }: PropsWithChildren<{ title: JSX.Element }>) {
  return (doctype +
  (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" type="image/png" href="/public/icons/favicon.png" />
        <title>{title}</title>
      </head>
      <body>{children}</body>
    </html>
  )) as string
}

// complete page without hidden items, sets width, header and bottom navi
// swap target for switching between auth and pub pages
// Updates data-variables having UI state

export function App({ children, ...props }: PropsWithChildren<PageProps>) {
  return (
    <div
      id={ID.app}
      class="max center transparent"
      hx-on={`htmx:after:process -> q('.glass').attr.class.assign({frosted: Number(q('${sel(ID.blurKeeper)}').value) > 0});`}
    >
      <DynamicAppBar {...props} />
      <Header />
      {children}
    </div>
  )
}

// sets up single or dual column page view
// swap target for tab change

export function Main({ children, ...props }: PropsWithChildren) {
  return (
    <main id={ID.main} class="center no-padding" {...props}>
      {children}
    </main>
  )
}

export function DualMain({ children, ...props }: PropsWithChildren) {
  return (
    <main id={ID.main} class="dualmain no-padding" {...props}>
      {children}
    </main>
  )
}

// Column container - 1 / page on mobile, 2/page on larger devices
// swap target for data refresh

interface ColumnProps {
  id: '1' | '2'
  pad?: BeerSizes
}

export function Column({ id, pad = 'no', children }: PropsWithChildren<ColumnProps>) {
  return (
    <section id={id === '1' ? ID.column1 : ID.column2} class={`scroll center-align no-margin ${pad}-padding`}>
      {children}
    </section>
  )
}

// A glass table that can grow long: the blur (backdrop-filter) is on this box, not on the table. The box is at most
// as tall as its Column and scrolls the table itself, so the blurred element never grows with the rows. Safari
// (macOS and iOS) drops a backdrop-filter on an element taller than about 16384 px (2^14): a compressor log with
// .glass on the table lost its blur at about 650 rows. The sticky thead / tfoot (.fixed) stick to the box and have
// .glass of their own (their blur over the rows under them). css: .table-box in app.css.

export function TableBox({ children }: PropsWithChildren) {
  return <div class="glass table-box">{children}</div>
}

type BlurProps = {
  class?: string
} & JSX.IntrinsicElements['div']

export function Blur(props: PropsWithChildren<BlurProps>) {
  return <div class={`glass ${props.class ?? ''}`}>{props.children}</div>
}
