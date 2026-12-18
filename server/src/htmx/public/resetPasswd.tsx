import { ID, sel } from '@/dom'
import { type PubHandlerProps } from '@/htmx/types'
import { Input, Password } from '@/htmx/lib/inputs'
import { hxErr, hxFieldErr, hxOk } from '@/htmx/lib/result'
import { errorPageResponse, pageResponse } from '@/htmx/lib/response'
import { PubCard } from './components'
import { pubPost } from '@/htmx/ctrl/hxPublic'
import { auth, db, logger } from '@/main'
import { toString } from '@/db/validation'
import { getUserByEmail, getUserById, updateUser } from '@/db/stores/user'
import { linkLifeText, setRegTime } from '@/db/stores/registrations'
import { getError } from '@/lib/error'
import { e } from '@/lib/utils'
import { validations } from '@/db/schemas/schema'
import type { KupleroAll } from '@/db/types'
import { Config } from '@/config'
import { eq } from 'drizzle-orm'
import { emailLink, emailReady, type Email } from '@/srvs/email'

const resetEmail: Email = {
  to: '',
  subject: 'Kuplator password reset requested',
  msg: 'Please use the link below to reset your Kuplator password:',
  url: '',
}

export function RequestPasswdPage() {
  return (
    <PubCard role="newpasswd">
      <form class="login-form" hx-post={pubPost('reset', 'request')} hx-swap="outerHTML" hx-indicator={sel(ID.wait)}>
        <fieldset class="small-round left-align">
          <legend class="left-align">
            <b>Request a new password</b>
          </legend>
          Please enter your email address to receive password reset link.
          <div class="space" />
          <Input required type="email" label="Email" name="email" autocomplete="username" />
          <div class="field">
            <button type="submit" class="small-elevate large">
              <i id={ID.wait}>lock_reset</i>
              Request
            </button>
          </div>
        </fieldset>
      </form>
    </PubCard>
  )
}
type Validations = typeof validations.$inferSelect

export async function resetPasswdPage(ep: string, { secret, userId }: Validations): Promise<Response> {
  let user: KupleroAll | undefined
  try {
    user = await getUserById(userId)
  } catch (err) {
    void getError(err)
  }
  if (!user) return errorPageResponse(410)

  const html = (
    <PubCard role="newpasswd">
      <form class="login-form" hx-post={pubPost('reset', 'reset', secret)} hx-swap="outerHTML">
        <fieldset class="small-round left-align">
          <legend class="left-align">
            <b>Reset password</b>
          </legend>
          <Password role="user" mode="new" username={user.email} />
          <div class="field">
            <button type="submit" class="small-elevate large">
              <i>lock_reset</i>
              Reset
            </button>
          </div>
        </fieldset>
      </form>
    </PubCard>
  ) as string

  return pageResponse(html)
}

// flow: hxPubPage(/login) => RequestPasswdPage(form) => hxPubPost(reset?op=request)
//    => resetPasswdHandler(request) => requestPasswd(sends email)
//
// user: deepLink(uuid?op=reset) => resetPasswdPage(form) =>  hxPubPost(reset?op=reset)
//    => resetPasswdHandler(reset) => resetPasswd(updates db)

export async function resetPasswdHandler(props: PubHandlerProps) {
  const op = props.params.get('op')

  if (op === 'request') {
    return requestPasswd(props)
  }
  if (op === 'reset') {
    return resetPasswd(props)
  }
  return hxOk()
}

export async function requestPasswd(props: PubHandlerProps) {
  const email = toString(props.form.get('email'), 'email')
  if (!email) return hxErr('form')

  // The answer must not tell if the address has an account. So: a mail service that is
  // down is reported to everyone before the lookup, and after it everyone gets the same page.
  if (!(await emailReady())) return hxErr('net', 'mail service is unavailable, please try again later')

  const secret = crypto.randomUUID()
  const mail = { ...resetEmail, to: email, url: `${Config.serviceUrl}/htmx/deep/${secret}?op=reset` }

  let known = false
  try {
    const dbUser = await getUserByEmail(email)
    if (dbUser && dbUser.id > 0) {
      known = true
      await setRegTime(secret, dbUser.id)
    } else {
      logger.warn('requestPasswd: Ignoring unknown email address provided', email)
    }
  } catch (err) {
    return hxErr('db', err)
  }
  if (known) {
    try {
      await emailLink(mail)
    } catch (err) {
      // rare (the service was up a moment ago): logged for the admin, the page tells how to retry
      logger.error('requestPasswd: could not send the reset mail to', email, err)
    }
  }

  return hxOk(
    <fieldset class="small-round left-align">
      <legend class="left-align">
        <b>Check your email</b>
      </legend>
      <p>If {e`${email}`} is registered, a reset link was sent to it.</p>
      <p>The link is valid for {linkLifeText()}. It can take a few minutes to arrive; check the spam folder too.</p>
      <p>
        No mail?{' '}
        <a class="link" href="/reset">
          Try again
        </a>{' '}
        or contact the admin.
      </p>
    </fieldset>
  )
}

export async function resetPasswd({ params, form }: PubHandlerProps) {
  const secret = toString(params.get('id'), 'short')
  logger.debug('resetting password for', secret)

  const passwd = toString(form.get('new-password'), 'passwd')
  if (!secret) return hxErr('form')
  if (!passwd) return hxFieldErr('new-password', 'form')

  // trust only supplied secret so find original request again

  let val: Validations | undefined
  try {
    val = await db.query.validations.findFirst({ where: { secret } })
  } catch (err) {
    getError(err)
  }
  if (!val || val.expiresAt.getTime() < Date.now()) return hxErr('expired')

  // then fetch user, update password hash and remove request

  let dbUser: KupleroAll | undefined
  try {
    dbUser = await getUserById(val.userId)
  } catch (err) {
    getError(err)
  }
  if (!dbUser) return hxErr('expired')

  try {
    const pwHash = await auth.hashPassword(passwd)
    await updateUser(dbUser.id, { pwHash })
    await db.delete(validations).where(eq(validations.secret, secret))
  } catch (err) {
    return hxErr('db', err)
  }
  // a reset ends all sessions of the user: they hold the old hash, and may not be the user's own
  await auth.deleteSessionsById(dbUser.id)

  // oxfmt-ignore
  return hxOk(
    <fieldset class="small-round left-align">
      <legend class="left-align">
        <b>Password changed</b>
      </legend>
      <p>
        You can now <a class="link" href="/login">log in</a> with the new password
      </p>
    </fieldset>
  )
}
