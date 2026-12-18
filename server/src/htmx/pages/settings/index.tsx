import { ID, sel } from '@/dom'
import type { Session } from '@/srvs/session'
import { AdminTools } from '@/htmx/pages/settings/admin'
import { apiGet, appPages } from '@/htmx/ctrl/urls'
import { SvgIcon } from '@/htmx/lib/svgicons'
import { StaffTools } from './staff'

export function ExtrasSidebar({ ses }: { ses: Session }) {
  const upage = appPages.user
  const apage = appPages.admin
  const bpage = appPages.staff
  return (
    <>
      <details name="sidemenu" open={!ses.isLarge}>
        <summary>
          <button class="transparent left-align">
            {upage.type === 'svg' ? <SvgIcon icon={upage.icon} class="medium" /> : <i class="large">{upage.icon}</i>}
            <b>Settings</b>
            <i class="no-padding">arrow_drop_down</i>
          </button>
        </summary>
        <Settings />
      </details>
      {ses.user.isStaff && (
        <details name="sidemenu" class="top-margin">
          <summary>
            <button class="transparent left-align">
              {bpage.type === 'svg' ? <SvgIcon icon={bpage.icon} class="medium" /> : <i class="large">{bpage.icon}</i>}
              <b>Staff</b>
              <i class="no-padding">arrow_drop_down</i>
            </button>
          </summary>
          <StaffTools />
        </details>
      )}
      {ses.user.isAdmin && (
        <details name="sidemenu" class="top-margin">
          <summary>
            <button class="transparent left-align">
              {apage.type === 'svg' ? <SvgIcon icon={apage.icon} class="medium" /> : <i class="large">{apage.icon}</i>}
              <b>Admin</b>
              <i class="no-padding">arrow_drop_down</i>
            </button>
          </summary>
          <AdminTools />
        </details>
      )}
    </>
  )
}

export function Settings() {
  return (
    <nav class="vertical no-space no-margin">
      <a class="medium-padding opacity left-align small-gap" data-dialog={sel(ID.logout)}>
        <i class="large no-padding">logout</i>
        Logout
      </a>

      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('user', 'help')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">support</i>
        Help
      </a>

      <a class="medium-padding opacity left-align small-gap" data-dialog={sel(ID.palette)}>
        <i class="large no-padding">palette</i>
        Appearance
      </a>

      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('user', 'account')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">person_edit</i>
        <span>Account</span>
      </a>

      <a
        class="medium-padding opacity left-align small-gap"
        data-dialog={sel(ID.modal)}
        hx-get={apiGet('user', 'sessions')}
        hx-target={sel(ID.modalForm)}
        hx-swap="outerHTML"
      >
        <i class="large no-padding">key</i>
        <span>Sessions</span>
      </a>
    </nav>
  )
}
