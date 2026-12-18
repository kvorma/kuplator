import { hxOk } from '@/htmx/lib/result'
import type { GetProps } from '@/htmx/types'
import type { PageOps } from '@/htmx/ctrl/ops'
import { auth } from '@/main'
import { emptyKuplero } from '@/srvs/types'
import { SearchUser, accountActs } from './account'
import { AddUser, addUserActs } from './adduser'
import { AllSessions, sessionsActs } from './sessions'

// All operations of the admin tools: op name -> function. Admins only (checked in hxGet / hxPost).
// GET ops open a dialog. Each dialog posts with ?op=<dialog>&act=<action>, and the
// actions are listed in the dialog's own file.

export const adminOps = {
  get: {
    account: accountModal,
    adduser: addUserModal,
    sessions: sessionsModal,
  },
  post: {
    account: accountActs, //    settings/admin/account.tsx
    adduser: addUserActs, //    settings/admin/adduser.tsx
    sessions: sessionsActs, //  settings/admin/sessions.tsx
  },
} satisfies PageOps

// the dialogs search and check names in the list of all users, so refresh it first

async function accountModal({ ses }: GetProps) {
  await auth.loadUserList()
  return hxOk(<SearchUser ses={ses} />)
}

async function addUserModal({ ses }: GetProps) {
  await auth.loadUserList()
  ses.eph.kuplero = { ...emptyKuplero }
  return hxOk(<AddUser kuplero={ses.eph.kuplero} />)
}

function sessionsModal({ ses }: GetProps) {
  return hxOk(<AllSessions isMobile={ses.isMobile} />)
}
