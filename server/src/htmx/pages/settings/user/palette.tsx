import { ID, sel } from '@/dom'
import {
  toBackground,
  toColorScheme,
  toHistory,
  toTheme,
  toView,
  type DataViews,
  type History,
  type Themes,
} from '@/types'
import type { Session } from '@/srvs/session'
import type { PostProps } from '@/htmx/types'
import { logger } from '@/lib/logger'
import { toString, toInt } from '@/db/validation'
import { hdr, hxErr, hxOk } from '@/htmx/lib/result'
import { FillsList } from '@pages/fills'
import { Input, Slider, Toggle } from '@/htmx/lib/inputs'
import { apiPost } from '@/htmx/ctrl/urls'
import type { PostActs } from '@/htmx/ctrl/ops'
import type { BackgroundInDb } from '@/db/types'
import { HistoryDays } from '@/htmx/config'

export function Palette({ ses }: { ses: Session }) {
  const size = ses.isMobile ? ' top' : ' left medium-width'

  return (
    <>
      <dialog id={ID.palette} closedby="closerequest" class={'modal medium-elevate tiny-margin small-round' + size}>
        <legend>Appearance settings</legend>
        <nav class="vertical stretch-align">
          <Theme theme={ses.user.prefs.modes.theme} />
          <Blur bg={ses.bg} />
          <Background bg={ses.bg} demo={ses.user.isDemo} />
          <View view={ses.user.prefs.modes.view} history={ses.user.prefs.modes.history} />
        </nav>
        <nav class="right-align no-space">
          <button class="transparent link" commandfor={ID.palette} command="close">
            Close
          </button>
        </nav>
      </dialog>
    </>
  )
}

// the inputs updatePalette() (local.js) sets from the `setdata` event (the background of the session's color
// scheme, sent after a theme change): field of the update -> input

const paletteInputs = JSON.stringify({
  mode: { plain: sel(ID.bgPlain), default: sel(ID.bgDefault), url: sel(ID.bgUrl) },
  url: sel(ID.bgUrlKeeper),
  blur: sel(ID.blurKeeper),
  alpha: sel(ID.alphaKeeper),
})

function Theme({ theme }: { theme: Themes }) {
  return (
    <form
      id={ID.themeHub}
      hx-trigger="change"
      hx-vals="js:{prefers: preferredMode()}"
      hx-post={apiPost('user', 'palette', 'theme')}
      hx-on={`setdata from:self -> updatePalette(setdata, ${paletteInputs})`}
    >
      <fieldset class="small-round">
        <legend>Theme</legend>
        <nav class="max around-align">
          <label class="radio icon">
            <input
              id={ID.themeAuto}
              checked={theme === 'auto'}
              type="radio"
              name="theme"
              value="auto"
              hx-on:click="ui('mode', 'auto');"
            />
            <span>
              <i>light_mode_auto</i>
              <i class="error-text">check</i>
            </span>
            System
          </label>
          <label class="radio icon">
            <input
              checked={theme === 'light'}
              type="radio"
              name="theme"
              value="light"
              hx-on:click="ui('mode', 'light');"
            />
            <span>
              <i>light_mode</i>
              <i class="error-text">check</i>
            </span>
            Light
          </label>
          <label class="radio icon">
            <input
              checked={theme === 'dark'}
              type="radio"
              name="theme"
              value="dark"
              hx-on:click="ui('mode', 'dark');"
            />
            <span>
              <i>dark_mode</i>
              <i class="error-text">check</i>
            </span>
            Dark
          </label>
        </nav>
      </fieldset>
    </form>
  )
}

function Blur({ bg }: { bg: BackgroundInDb }) {
  return (
    <fieldset class="row wrap small-round max-w">
      <legend>Background blur</legend>
      <Slider
        id={ID.blurKeeper}
        label="blur value"
        name="blur"
        icon={<i>blur_off</i>}
        min="0"
        max="32"
        value={String(bg.blur)}
        hx-post={apiPost('user', 'palette', 'blur')}
        hx-vals="js:{blur: this.value }"
        hx-on:change={`
q(':root').style.setProperty('--blurvalue', this.value + 'px');
q('.glass').attr.class.assign({frosted: Number(this.value) > 0});
`}
      />
      <Slider
        id={ID.alphaKeeper}
        label="alpha"
        name="alpha"
        icon={<i>opacity</i>}
        min="1"
        max="9"
        value={String(bg.alpha)}
        hx-post={apiPost('user', 'palette', 'alpha')}
        hx-vals="js:{alpha: this.value }"
        hx-on:change="q(':root').style.setProperty('--refraction', '0.' + this.value);"
      />
    </fieldset>
  )
}

function View({ view, history }: { view: DataViews; history: History }) {
  return (
    <fieldset class="row small-round max-w">
      <legend>Display mode and history for long lists</legend>
      <Toggle
        label="Table / Cards"
        on="table"
        off="cards_stack"
        checked={view === 'card'}
        hx-post={apiPost('user', 'palette', 'view')}
        hx-target={sel(ID.column2)}
        hx-swap="outerHTML"
        // the page this tab shows: the server sends the fills list again if it is on it
        hx-vals="js:{view: this.checked ? 'card' : 'table', page: location.pathname.slice(1)}"
      />
      <Toggle
        label={HistoryDays === 365 ? '1 year / All' : `${HistoryDays} days / All`}
        on="background_dot_small"
        off="background_dot_large"
        checked={history === 'all'}
        hx-post={apiPost('user', 'palette', 'history')}
        hx-vals="js:{history: this.checked ? 'all' : 'year'}"
      />
    </fieldset>
  )
}

// demo user: no image url of its own (setBackground)

function Background({ bg, demo }: { bg: BackgroundInDb; demo: boolean }) {
  return (
    <form hx-trigger="change,keydown[key === 'Enter'] prevent" hx-post={apiPost('user', 'palette', 'bg')}>
      <fieldset class="max small-round max-w">
        <legend>Background image</legend>
        <nav class="max around-align">
          <label class="radio icon">
            <input id={ID.bgPlain} checked={bg.mode === 'plain'} type="radio" name="radiobg" value="plain" />
            <span>
              <i>landscape_2_off</i>
              <i class="error-text">check</i>
            </span>
            Off
          </label>
          <label class="radio icon">
            <input id={ID.bgDefault} checked={bg.mode === 'default'} type="radio" name="radiobg" value="default" />
            <span>
              <i>landscape_2</i>
              <i class="error-text">check</i>
            </span>
            Default
          </label>
          <label class="radio icon">
            <input
              id={ID.bgUrl}
              checked={bg.mode === 'url'}
              type="radio"
              name="radiobg"
              value="url"
              disabled={demo}
              hx-on={`htmx:after:request -> if (ctx.response.status < 400) { q(':root').style.setProperty('--bg-url', 'url(' + q('${sel(ID.bgUrlKeeper)}').value + ')') }`}
            />
            <span>
              <i>add_photo_alternate</i>
              <i class="error-text">check</i>
            </span>
            Select own
          </label>
        </nav>
        <Input label="url" type="url" name="bgurl" id={ID.bgUrlKeeper} value={bg.url ?? ''} disabled={demo} />
      </fieldset>
    </form>
  )
}

// POST /htmx/auth/user?op=palette&act=<action>

export const paletteActs = {
  theme: setTheme, //     light / dark / auto
  blur: setBlur, //       background blur slider
  alpha: setAlpha, //     background transparency slider
  view: setView, //       cards / table
  history: setHistory, // how far back the long lists go
  bg: setBackground, //   background image
} satisfies PostActs

// 'auto' follows the browser's color scheme, which the form sends as 'prefers'

async function setTheme({ form, ses }: PostProps) {
  const theme = toTheme(form.get('theme'))
  const newcs = theme === 'auto' ? toColorScheme(form.get('prefers')) : theme

  const res = await ses.user.setPreferences({ modes: { theme } })
  if (!res.ok) return hxErr('db', res.error)
  if (newcs) ses.dev.cs = newcs // the other sessions keep their color scheme until their browser reports one

  logger.debug('triggering DOM update to', newcs, ses.bg)
  return hxOk('', hdr.data(ID.themeHub, ses.bg))
}

// blur, alpha and background are stored separately for the dark and the light scheme

async function setBlur({ form, ses }: PostProps) {
  const res = await ses.user.setPreferences({ [ses.dev.cs]: { blur: toInt(form.get('blur')) } })
  return res.ok ? hxOk() : hxErr('db', res.error)
}

async function setAlpha({ form, ses }: PostProps) {
  const res = await ses.user.setPreferences({ [ses.dev.cs]: { alpha: toInt(form.get('alpha')) } })
  return res.ok ? hxOk() : hxErr('db', res.error)
}

async function setBackground({ form, ses }: PostProps) {
  // the demo sessions share one set of settings: a visitor's image url would show to the other visitors
  const mode = toBackground(form.get('radiobg'))
  if (ses.user.isDemo && mode === 'url') return hxErr('demo')
  const url = ses.user.isDemo ? undefined : toString(form.get('bgurl'), 'url', true)
  const bg = { mode, url }
  const res = await ses.user.setPreferences({ [ses.dev.cs]: bg })
  return res.ok ? hxOk() : hxErr('db', res.error)
}

// the lists show the new history on their next render (no refresh while the palette is open)

async function setHistory({ form, ses }: PostProps) {
  const res = await ses.user.setPreferences({ modes: { history: toHistory(form.get('history')) } })
  return res.ok ? hxOk() : hxErr('db', res.error)
}

// if the fills list is visible on the page the request came from (?page, the tab's url), send it again in the new
// view. Also when the view did not change: another tab or device of the user may have set it already, this tab
// still shows the old one.

async function setView(props: PostProps) {
  const { form, ses } = props
  const view = toView(form.get('view'))
  const res = await ses.user.setPreferences({ modes: { view } })
  if (!res.ok) return hxErr('db', res.error)

  const page = form.get('page')
  if (page === 'fills' || (page === 'tanks' && !ses.isMobile)) {
    await ses.user.reloadCaches()
    return hxOk(<FillsList {...props} />)
  }
  return hxOk()
}
