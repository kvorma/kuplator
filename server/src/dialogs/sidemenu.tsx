import { ID } from '@/dom'
import { e } from '@/lib/utils'
import type { Session } from '@/srvs/session'
import { ExtrasSidebar } from '@/htmx/pages/settings'
import { Config } from '@/config'
import { runID } from '@/main'

// A native popover (popover attribute, opened by popovertarget in topbar.tsx), not a beercss dialog:
// the browser opens and closes it, also on Esc, a click outside and the back gesture on Android.
// Used on mobiles/tablets to display less often needed menu items.

export function SideMenu({ ses }: { ses: Session }) {
  return (
    <dialog popover id={ID.sidemenu} class="sidemenu left small-blur">
      <header class="padding">
        <nav>
          <h6>Preferences</h6>
          <button class="transparent circle large" popovertarget={ID.sidemenu} popovertargetaction="hide">
            <i>close</i>
          </button>
        </nav>
        User: {e`${ses.user.name}`}
        <br />
        {Config.devMode && (
          <>
            Ses: {ses.token.slice(24)}
            <br />
            Run: {runID}
            <br />
          </>
        )}{' '}
      </header>

      <ExtrasSidebar ses={ses} />
    </dialog>
  )
}
