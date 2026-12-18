import { ID } from '@/dom'
import { CancelButton, DeleteButton, ModalBody } from '@/dialogs/modal'
import type { Session } from '@/srvs/session'
import { ChPassword, ChNames, Properties } from '@pages/settings/accountFields'
import type { PostProps } from '@/htmx/types'
import type { PostActs } from '@/htmx/ctrl/ops'
import { hdr, hxErr, hxFieldErr, hxMsg, hxOk } from '@/htmx/lib/result'
import { e } from '@/lib/utils'
import { auth, db, logger } from '@/main'
import { toInt, toRole, toString } from '@/db/validation'
import type { Kuplero, KupleroAll } from '@/db/types'
import { kupleros } from '@/db/schemas/schema'
import { eq } from 'drizzle-orm'
import { apiPost } from '@/htmx/ctrl/urls'
import { ActiveSearch, searchResults } from '@/htmx/lib/activeSearch'
import { byName, contains } from '@/lib/names'

export function SearchUser({ ses }: { ses: Session }) {
  return (
    <ActiveSearch
      isMobile={ses.isMobile}
      data={ses.user.id}
      placeholder="username or email"
      post={apiPost('admin', 'account', 'search')}
      title="matching users"
    >
      <tr>
        <th>username</th>
        <th>email</th>
      </tr>
    </ActiveSearch>
  )
}

export function EditUser({ dbuser }: { dbuser: KupleroAll }) {
  return (
    <ModalBody>
      <legend>{e`User: ${dbuser.name} (${dbuser.id})`}</legend>
      <ChPassword user={dbuser} role="admin" id={dbuser.id} />
      <ChNames user={dbuser} role="admin" id={dbuser.id} />
      <Properties user={dbuser} act="account" id={dbuser.id} />
      <nav class="no-space">
        <DeleteButton msg="this account" post={apiPost('admin', 'account', 'delete', dbuser.id)} />
        <div class="space max" />
        <CancelButton label="Close" />
      </nav>
    </ModalBody>
  )
}

// POST /htmx/auth/admin?op=account&act=<action>[&id=<user>]
// search and select pick the user to edit, the rest change the user in ?id= (not one kept in the session: two
// tabs of one login share it).

export const accountActs = {
  search: searchUsers, //   typing in the search field
  select: selectUser, //    click on a search result: ?id=
  name: setName, //         submit name + email
  passwd: setPassword, //   submit new password
  role: setRole, //         role radio buttons
  activated: setActivated, // toggles
  disabled: setDisabled,
  delete: deleteUser, //    Delete button
} satisfies PostActs

// lists matching users. Enter in the search field opens the first match.

function searchUsers(props: PostProps) {
  const { form } = props
  const term = form.get('search')
  if (typeof term !== 'string') return hxErr('form')

  const found = auth.allUsers
    .filter((k) => contains(k.name, term) || contains(k.email, term))
    .sort((a, b) => byName(a.name, b.name))
  if (form.get('key') === 'Enter' && found[0]) return showUser(found[0].id)

  return hxOk(
    searchResults(10, found, (k, i) => (
      <tr hx-post={apiPost('admin', 'account', 'select', k.id)}>
        <td class={`${i === 0 ? 'bold ' : ''}link`}>{e`${k.name}`}</td>
        <td class={`${i === 0 ? 'bold ' : ''}link`}>{e`${k.email}`}</td>
      </tr>
    ))
  )
}

function selectUser({ params }: PostProps) {
  return showUser(toInt(params.get('id')))
}

// replace the search dialog with the edit form of the user

function showUser(id: number | undefined) {
  const dbuser = auth.users.get(id ?? 0)
  if (!dbuser || !id) return hxErr('id')

  const html = (<EditUser dbuser={dbuser} />) as string
  return hxOk(html, hdr.retarget(ID.modalForm), hdr.reswap('outerHTML'))
}

// the user in ?id=, 0 when there is no such user

function userId({ params }: PostProps) {
  const id = toInt(params.get('id')) ?? 0
  return auth.users.get(id) ? id : 0
}

function setName(props: PostProps) {
  const id = userId(props)
  if (!id) return hxErr('id')
  const name = toString(props.form.get('name'), 'name')
  const email = toString(props.form.get('email'), 'email')
  if (!auth.isValidName(name, id)) return hxFieldErr('name', 'reserved')
  if (!auth.isValidEmail(email, id)) return hxFieldErr('email', 'reserved')

  return updateUser(id, { name, email })
}

async function setPassword(props: PostProps) {
  const newpw = toString(props.form.get('new-password'), 'passwd')
  if (!newpw) return hxFieldErr('new-password', 'form')

  return updateUser(userId(props), { pwHash: await auth.hashPassword(newpw) })
}

function setRole(props: PostProps) {
  return updateUser(userId(props), { role: toRole(props.form.get('role')) })
}

function setActivated(props: PostProps) {
  return updateUser(userId(props), { activated: props.form.get('activated') !== 'false' })
}

function setDisabled(props: PostProps) {
  return updateUser(userId(props), { disabled: props.form.get('disabled') === 'true' })
}

async function deleteUser(props: PostProps) {
  const id = userId(props)
  if (!id) return hxErr('id')

  const res = await auth.deleteUser(id)
  return res.ok ? hxMsg('Account deleted') : hxErr('db', res.error)
}

// update the user in the db, then in the user cache and the user's live sessions. id 0: no such user

async function updateUser(id: number, updates: Partial<Kuplero>) {
  if (!id) return hxErr('id')

  logger.debug('user id, updates:', id, updates)
  try {
    await db.update(kupleros).set(updates).where(eq(kupleros.id, id))
    await auth.refreshUser(id)
    return hxMsg('changes saved')
  } catch (err) {
    return hxErr('db', err)
  }
}
