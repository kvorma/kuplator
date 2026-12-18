import { hxOk } from '@/htmx/lib/result'
import type { GetProps } from '@/htmx/types'
import { Account, accountActs } from './account'
import { paletteActs } from './palette'
import { auth } from '@/main'
import { HelpDialog } from './help'
import { sessionsActs, SessionsTable } from './sessions'
import type { PageOps } from '@/htmx/ctrl/ops'

// All operations of the user's own settings: op name -> function.
// GET ops open a dialog. Each dialog posts with ?op=<dialog>&act=<action>, and the
// actions are listed in the dialog's own file. The palette dialog has no GET: it is rendered
// into every page (dialogs/index.tsx).

export const userOps = {
  get: {
    help: helpModal,
    account: accountModal,
    sessions: sessionsModal,
  },
  post: {
    account: accountActs, //    settings/user/account.tsx
    palette: paletteActs, //    settings/user/palette.tsx
    sessions: sessionsActs, //  settings/user/sessions.tsx
  },
} satisfies PageOps

function helpModal() {
  return hxOk(<HelpDialog />)
}

// name and email have to be unique, so refresh the list of all users first

async function accountModal({ ses }: GetProps) {
  await auth.loadUserList()
  return hxOk(<Account ses={ses} />)
}

function sessionsModal({ ses }: GetProps) {
  return hxOk(<SessionsTable ses={ses} />)
}
