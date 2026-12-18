import { ID, sel } from '@/dom'
import { apiGet } from '@/htmx/ctrl/urls'

export function StaffTools() {
  return (
    <nav class="vertical no-space no-margin">
      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('staff', 'newmotd')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">notifications</i>
        <span>Message all</span>
      </a>
      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('staff', 'delmotd')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">notifications_off</i>
        <span>Cancel msg</span>
      </a>
    </nav>
  )
}
