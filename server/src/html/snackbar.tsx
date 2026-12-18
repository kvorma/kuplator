import { apiPost, logoutUrl } from '@/htmx/ctrl/urls'
import { ID, sel } from '@/dom'
import { SvgIcon } from '@/htmx/lib/svgicons'

// messaging system from server to user. UI is beercss snackbar, messages go with
// HTMX headers

export type SnackErrors = 'error' | 'logout' | 'reload'
export type SnackMessages = 'note'

export function SnackBar() {
  return (
    <>
      <Motd />
      <Snack type="message" />
      <Snack type="error" />
    </>
  )
}

const snackId = { message: ID.sbMessage, error: ID.sbError } as const
const icons = { message: 'urmas', error: 'sink' } as const

function Snack({ type }: { type: 'message' | 'error' }) {
  // delay is now defined in local.js
  const color = type === 'message' ? 'bottom primary' : 'top error'
  return (
    <div
      id={snackId[type]}
      class={`snackbar ${color} between-align large-elevate small-round`}
      popover
      hx-on={`
note -> q('#sb-${type}-text').textContent = msg; 
        if (Number(code) > 204) q('#sb-${type}-code').textContent = code;
handleSnackbar('${type}', sub, '${sel(snackId[type])}', '${sel(ID.modal)}', '${logoutUrl}');`}
    >
      <SvgIcon icon={icons[type]} class="extra left-padding" />
      <span id={`sb-${type}-text`}>text goes here..</span>
      <span id={`sb-${type}-code`} class="empty"></span>
    </div>
  )
}

// message of the day (srvs/motd.ts, the `motd` event from hxGet.ts): plain texts, one paragraph each, shown at the
// top until tapped or for 20 s (showMotd in local.js)
function Motd() {
  return (
    <div
      id={ID.sbMotd}
      class="snackbar top secondary-container large-elevate small-round"
      popover="manual"
      hx-on:click="this.hidePopover()"
      hx-on="motd -> await showMotd(this, '#sb-motd-text', msgs);"
      hx-post={apiPost('browser', 'motd')}
    >
      <SvgIcon icon="urmas" class="uber right-margin mirror" />
      <div id="sb-motd-text"></div>
    </div>
  )
}
