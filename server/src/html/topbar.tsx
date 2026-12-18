// Various components to build full page

import { ID } from '@/dom'

// Topbar has 5 slots for page controls. L1 is normally reserved for timer. L2 & L3 are on the left side
// and available. R1 is reserved for the Kupla-icon/spinner/menu button and R2 is available. side scrolls.
// Slots are swap targets, see README. Keep compact for mobiles.

export function Header() {
  return (
    <header class="topbar front no-padding">
      <nav class="between-align medium-elevate background no-border round horizontal-padding glass frosted">
        <div class="horizontal left-align middle-align">
          <div id={ID.hspaceL1} class="empty"></div>
          <div id={ID.hspaceL2} class="empty"></div>
          <div id={ID.hspaceL3} class="empty"></div>
        </div>
        <div class="horizontal right-align middle-align">
          <div id={ID.hspaceR2} class="empty"></div>
          <Kuplero />
        </div>
      </nav>
    </header>
  )
}

function Kuplero() {
  return (
    <div>
      <button class="transparent circle large no-margin no-padding medium-elevate" popovertarget={ID.sidemenu}>
        <img id={ID.spinner} class="responsive" src="/public/icons/kuplero_192.png" alt="Kuplero logo" />
      </button>
    </div>
  )
}
