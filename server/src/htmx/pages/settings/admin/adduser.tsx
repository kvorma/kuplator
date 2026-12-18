import { Store } from '@/htmx/lib/inputs'
import { Properties, NameAndPw } from '../accountFields'
import { hxErr, hxFieldErr, hxMsg, hxOk } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import type { PostActs } from '@/htmx/ctrl/ops'
import type { Kuplero } from '@/db/types'
import { auth, logger } from '@/main'
import { toRole, toString, userInsertZchema } from '@/db/validation'
import { apiPost } from '@/htmx/ctrl/urls'
import { addUser } from '@/db/stores/user'
import { ModalForm } from '@/dialogs/modal'

export function AddUser({ kuplero }: { kuplero: Kuplero }) {
  return (
    <ModalForm post={apiPost('admin', 'adduser', 'submit')}>
      <Store data={kuplero.id} />
      <legend>Add a new Kuplero</legend>
      <NameAndPw role="admin" />
      <Properties user={kuplero} act="adduser" />
    </ModalForm>
  )
}

// POST /htmx/auth/admin?op=adduser&act=<action>
// The new user is collected in ses.eph.kuplero: toggles and role as they are clicked,
// the rest on submit.

export const addUserActs = {
  role: setRole, //         role radio buttons
  activated: setActivated, // toggles
  disabled: setDisabled,
  submit: addNewUser, //    submit the form
} satisfies PostActs

function setRole({ form, ses }: PostProps) {
  const role = toRole(form.get('role'))
  if (role) ses.eph.kuplero.role = role
  return hxOk()
}

function setActivated({ form, ses }: PostProps) {
  ses.eph.kuplero.activated = form.get('activated') !== 'false'
  return hxOk()
}

function setDisabled({ form, ses }: PostProps) {
  ses.eph.kuplero.disabled = form.get('disabled') === 'true'
  return hxOk()
}

async function addNewUser({ form, ses }: PostProps) {
  const kuplero = ses.eph.kuplero
  const name = toString(form.get('name'), 'name')
  const email = toString(form.get('email'), 'email')
  if (!auth.isValidName(name, 0)) return hxFieldErr('name', 'reserved')
  if (!auth.isValidEmail(email, 0)) return hxFieldErr('email', 'reserved')

  const newpw = toString(form.get('new-password'), 'passwd')
  if (!newpw) return hxFieldErr('new-password', 'form')

  kuplero.name = name
  kuplero.email = email
  kuplero.pwHash = await auth.hashPassword(newpw)

  logger.debug('new user =', kuplero)
  if (!userInsertZchema.validate(kuplero)) return hxErr('form')

  try {
    await addUser(kuplero)
    await auth.loadUserList() // the dialog stays open: the next add must see this name and email
    return hxMsg('User added')
  } catch (err) {
    return hxErr('db', err)
  }
}
