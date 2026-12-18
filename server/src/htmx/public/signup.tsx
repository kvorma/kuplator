import { ID, sel } from '@/dom'
import { type PubHandlerProps } from '@/htmx/types'
import { hxErr, hxFieldErr, hxOk } from '@/htmx/lib/result'
import { errorPageResponse, pageResponse } from '@/htmx/lib/response'
import { PubCard } from './components'
import { NameAndPw } from '@pages/settings/accountFields'
import { pubPost } from '@/htmx/ctrl/hxPublic'
import { Input } from '@/htmx/lib/inputs'
import { auth, db, logger } from '@/main'
import { kupleros, validations } from '@/db/schemas/schema'
import { addUser, deleteUser } from '@/db/stores/user'
import { linkExpiresAt, linkLifeText, setRegTime } from '@/db/stores/registrations'
import { toString, userInsertZchema } from '@/db/validation'
import { getError } from '@/lib/error'
import { e } from '@/lib/utils'
import { emptyKuplero } from '@/srvs/types'
import { Config, Secret } from '@/config'
import { eq } from 'drizzle-orm'
import { emailLink, emailReady, type Email } from '@/srvs/email'

const signUpEmail: Email = {
  to: '',
  subject: 'Kuplator account activation requested',
  msg: 'Please use the link below to activate your Kuplator account:',
  url: '',
}

export function SignupPage() {
  return (
    <PubCard role="newuser">
      <form class="login-form" hx-post={pubPost('signup', 'signup')} hx-swap="outerHTML" hx-indicator={sel(ID.wait)}>
        <NameAndPw role="user" legend={<b>Sign up to Kuplator</b>}>
          <Input required name="kupla" label="Kupla secret" maxlength={32} />
        </NameAndPw>
        <div class="field">
          <button type="submit" class="small-elevate large">
            <i id={ID.wait}>login</i>
            Request
          </button>
        </div>
      </form>
    </PubCard>
  )
}

// flow: hxPubPage(/login) => SignupPage(form) => hxPubPost(newuser?op=signup)
//    => signup (checks, stores the user, sends the email)
//
// user: deepLink(uuid?op=confirm) => confirmSignup(updates db)

export async function signup({ form }: PubHandlerProps) {
  const kuplero = { ...emptyKuplero }
  const kupla = toString(form.get('kupla'), 'short')
  const name = toString(form.get('name'), 'name')
  const email = toString(form.get('email'), 'email')
  // the secret first: only those who know it may learn which names and emails are in use
  if (kupla !== Secret.kupleroSecret) return hxFieldErr('kupla', 'secret')
  if (!auth.isValidName(name, 0)) return hxFieldErr('name', 'reserved')
  if (!auth.isValidEmail(email, 0)) return hxFieldErr('email', 'reserved')

  kuplero.name = name
  kuplero.email = email
  kuplero.activated = false

  const newpw = toString(form.get('new-password'), 'passwd')
  if (!newpw) return hxFieldErr('new-password', 'form')

  kuplero.pwHash = await auth.hashPassword(newpw)
  const secret = crypto.randomUUID()
  const mail = { ...signUpEmail, to: email, url: `${Config.serviceUrl}/htmx/deep/${secret}?op=confirm` }

  logger.debug('new user =', kuplero)

  if (userInsertZchema.validate(kuplero)) {
    // no account without a way to confirm it
    if (!(await emailReady())) return hxErr('net', 'mail service is unavailable, please try again later')

    let userId: number
    try {
      // an account that is not confirmed in time is removed by the hourly job (Views.deleteExpired)
      const [user] = await addUser({ ...kuplero, expiresAt: linkExpiresAt() })
      if (!user) throw new Error('database insert returned empty response')
      userId = user.id
      await setRegTime(secret, userId)
    } catch (err) {
      return hxErr('db', err)
    }
    try {
      await emailLink(mail)
    } catch (err) {
      // no mail, no way to confirm: remove the account so that the name and email are free for a retry
      await deleteUser(userId).catch((e) => getError(e))
      return hxErr('net', err)
    }
    await auth.loadUserList()
  } else {
    return hxErr('form')
  }

  return hxOk(
    <fieldset class="small-round left-align">
      <legend class="left-align">
        <b>Account created</b>
      </legend>
      <p>Sent email to {e`${email}`}</p>
      <p>Please check your email box and respond within {linkLifeText()} to activate the account.</p>
    </fieldset>
  )
}

type Validations = typeof validations.$inferSelect

export async function confirmSignup(ep: string, { secret, userId }: Validations): Promise<Response> {
  logger.debug('confirm', userId, secret)

  try {
    await db.update(kupleros).set({ activated: true, expiresAt: null }).where(eq(kupleros.id, userId))
    await db.delete(validations).where(eq(validations.secret, secret))
  } catch (err) {
    void getError(err)
    return errorPageResponse(410)
  }
  // oxfmt-ignore
  return pageResponse((
      <PubCard role="response">
        <fieldset class="small-round left-align">
          <legend class="left-align">
            <b>Welcome to Kuplator!</b>
          </legend>
          <p>
            You can now <a class="link" href="/login"> log in</a>
          </p>
        </fieldset>
      </PubCard>
    ) as string
  )
}
