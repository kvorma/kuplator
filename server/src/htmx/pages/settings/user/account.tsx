import type { Session } from '@/srvs/session'
import { FieldSet, Store } from '@/htmx/lib/inputs'
import { hxErr, hxFieldErr, hxMsg } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import type { PostActs } from '@/htmx/ctrl/ops'
import { auth } from '@/main'
import type { Kuplero } from '@/db/types'
import { toString } from '@/db/validation'
import { bye } from '@/htmx/public/login'
import { ChPassword, ChNames } from '../accountFields'
import { apiPost } from '@/htmx/ctrl/urls'
import { ButtonsRow, DeleteClose, ModalBody } from '@/dialogs/modal'

export function Account({ ses }: { ses: Session }) {
  return (
    <ModalBody class="scroll">
      <FieldSet flat label="Change user information">
        <Store data={ses.user.id} />
        <ChPassword role="user" user={ses.user.info} />
        <ChNames role="user" user={ses.user.info} />
      </FieldSet>
      <ButtonsRow>
        <DeleteClose msg="your account" post={apiPost('user', 'account', 'delete')} />
      </ButtonsRow>
    </ModalBody>
  )
}

// POST /htmx/auth/user?op=account&act=<action>

export const accountActs = {
  name: setName, //         submit name + email
  passwd: setPassword, //   submit old + new password
  delete: deleteAccount, // Delete button
} satisfies PostActs

async function setName({ form, ses }: PostProps) {
  const name = toString(form.get('name'), 'name')
  const email = toString(form.get('email'), 'email')
  if (!auth.isValidName(name, ses.user.id)) return hxFieldErr('name', 'reserved')
  if (!auth.isValidEmail(email, ses.user.id)) return hxFieldErr('email', 'reserved')

  return saveInfo(ses, { name, email })
}

async function setPassword({ form, ses }: PostProps) {
  const oldpw = form.get('current-password') // as typed: checked against the hash, not the password rules
  const newpw = toString(form.get('new-password'), 'passwd')
  if (typeof oldpw !== 'string' || !oldpw) return hxFieldErr('current-password', 'form')
  if (!newpw) return hxFieldErr('new-password', 'form')

  const res = await auth.newPassword(oldpw, newpw, ses.user.pwHash)
  if (!res.ok) return hxFieldErr('current-password', 'passwd')

  return saveInfo(ses, { pwHash: res.data })
}

async function deleteAccount({ ses }: PostProps) {
  const res = await auth.deleteUser(ses.user.id)
  return res.ok ? bye('Account removed. good bye!') : hxErr('db', res.error)
}

async function saveInfo(ses: Session, updates: Partial<Kuplero>) {
  const res = await ses.user.setUserInfo(updates)
  if (!res.ok) return hxErr('db', res.error)

  await auth.refreshUser(ses.user.id) // the user's other sessions and the list of all users
  return hxMsg('changes saved')
}
