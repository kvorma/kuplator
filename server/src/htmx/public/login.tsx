import { Config, Secret } from '@/config'
import { toInt, toString } from '@/db/validation'
import { toTheme } from '@/types'
import { hdr, hxErr, hxOk } from '@/htmx/lib/result'
import { type PostProps, type PubHandlerProps, toDeviceClass } from '@/htmx/types'
import { auth, logger } from '@/main'
import { Input, Password } from '@/htmx/lib/inputs'
import { PubCard } from './components'
import { pubPost, pubUrl } from '@/htmx/ctrl/hxPublic'
import { ID, sel } from '@/dom'
import { Main } from '@/html/page'
import { SvgIcon } from '@/htmx/lib/svgicons'
import { parseClientHints } from '@/lib/utils'

export function LoginPage() {
  return (
    <PubCard role="login">
      <form
        class="login-form"
        hx-post={pubUrl('login')}
        hx-vals="js:{width: window.innerWidth, theme: preferredMode()}"
      >
        <fieldset class="small-round">
          <legend class="left-align">
            <b>Kuplator Sign In</b>
          </legend>
          <Input required type="email" label="Email" name="username" autocomplete="username" />
          <Password mode="current" role="user" size="18" />
          <div class="field">
            <button type="submit" class="small-elevate">
              <i>login</i>
              Sign In
            </button>
          </div>
          {Config.demoUser && (
            <div class="field">
              <button
                class="small-elevate"
                type="button"
                name="demo"
                hx-post={pubPost('login', 'demo')}
                hx-vals="js:{width: window.innerWidth, theme: preferredMode()}"
              >
                <i>login</i>
                Demo
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </PubCard>
  )
}

export async function hxLogin({ req, params, form }: PubHandlerProps) {
  const cookies = req.cookies
  const userAgent = req.headers.get('user-agent')
  const clientHints = parseClientHints(req.headers)
  const demoUser = params.get('op') === 'demo' ? Config.demoUser : undefined
  const user = demoUser ?? toString(form.get('username'), 'email') // lowercased, as in the users view
  const passwd = demoUser ? 'not needed' : form.get('current-password')
  const width = toInt(form.get('width'))
  const theme = toTheme(form.get('theme'))

  if (!user || typeof passwd !== 'string' || !passwd || !width) return hxErr('form')

  const login = await auth.login(user, passwd, toDeviceClass(width), userAgent, clientHints, !!demoUser)
  if (!login.ok) {
    const code = login.error.code
    logger.info('Login failure:', user, `${code}: ${login.error.message}`)
    return hxErr(code === 403 ? 'disabled' : code === 401 ? 'login' : 'db')
  }
  logger.info('Logged in:', user)
  if (width) login.data.setDeviceWidth(width)
  if (theme) login.data.updateTheme(theme)

  cookies.set(Secret.sessionKeksi, login.data.token, {
    maxAge: Config.atokenExpiry,
    httpOnly: true,
    secure: !Config.devMode, // the __Host- cookie name (config.ts) requires Secure
    path: '/',
    sameSite: 'strict',
  })
  // Modified cookies from the request are automatically applied to the response

  return hxOk('', hdr.redirect('/'))
}

// the only POST without an op table (see hxPost.ts)

export async function hxLogout({ req, ses }: PostProps) {
  await auth.logout(ses.token)
  req.cookies.delete(Secret.sessionKeksi)
  return bye()
}

// Goodbye screen that replaces the whole app, then loads the login page after 3 seconds.
// Used for logout, account removal and requests without a valid session.

export function bye(reason: string = 'See you later!') {
  return hxOk(
    <Main
      hx-history="false"
      hx-trigger="load delay:3s"
      hx-get={pubUrl('login')}
      hx-target={sel(ID.app)}
      hx-swap="innerHTML"
    >
      <div class="absolute center middle round blur">
        <article class="padding transparent middle-align center-align">
          <SvgIcon icon="urmas" class="uber mirror" />
          <h6>{reason}</h6>
        </article>
      </div>
    </Main>,
    hdr.retarget(ID.app),
    hdr.reswap('innerHTML')
  )
}
