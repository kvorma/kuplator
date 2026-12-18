import type { PageOps } from '@/htmx/ctrl/ops'
import { motdModal, saveMotd } from './newMotd'
import { motdListModal, cancelMotd } from './delMotd'

// All operations of the staff tools: op name -> function. Staff and admins only (checked in hxGet / hxPost).
// GET ops open a dialog. Each dialog posts with ?op=<dialog>&act=<action>, and the
// actions are listed in the dialog's own file.

export const staffOps = {
  get: {
    newmotd: motdModal,
    delmotd: motdListModal,
  },
  post: {
    newmotd: saveMotd,
    delmotd: cancelMotd,
  },
} satisfies PageOps
