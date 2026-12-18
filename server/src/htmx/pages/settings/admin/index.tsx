import { ID, sel } from '@/dom'
import { apiGet } from '@/htmx/ctrl/urls'

export function AdminTools() {
  return (
    <nav class="vertical no-space no-margin">
      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('admin', 'account')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">person_edit</i>
        <span>Edit User</span>
      </a>
      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('admin', 'adduser')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">person_add</i>
        <span>Add User</span>
      </a>

      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('admin', 'sessions')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">key</i>
        <span>Sessions</span>
      </a>
    </nav>
  )
}
