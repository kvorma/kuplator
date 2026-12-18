import { ID, sel } from '@/dom'
import { e } from '@/lib/utils'
import { HxPartial } from '@/htmx/lib/partial'
import type { PageProps } from '@/html'
import { ExtrasSidebar } from '@/htmx/pages/settings'
import { appPages, tabUrl, type AppPageItem, type GetEpName } from '@/htmx/ctrl/urls'
import { SvgIcon } from '@/htmx/lib/svgicons'
import type { BeerSizes } from '@/htmx/types'
import { Config } from '@/config'
import { runID } from '@/main'

// Page navigation - bottom tab bar for mobiles / tablets, side bar for wider displays
// Adapts if window resized or device turned to landscape etc.

// Selects bottom / side app bar

export const DynamicAppBar = (props: PageProps) =>
  props.ses.isLarge ? <SideAppBar {...props} /> : <BottomAppBar {...props} />

// Update app bar

export const addAppBar = (props: PageProps) =>
  (
    <HxPartial target={ID.appbar} swap="outerHTML">
      <DynamicAppBar {...props} />
    </HxPartial>
  ) as string

// side bar for larger displays

export function SideAppBar({ ses, tabs, page }: PageProps) {
  return (
    <nav
      class={`max left front medium-elevate background no-border small-round side-appbar glass frosted`}
      hx-indicator:inherited={sel(ID.spinner)}
      id={ID.appbar}
    >
      <header class="small left-align">
        <h4>Kuplator</h4>
        User: {e`${ses.user.name}`}
        <br />
        {Config.devMode && (
          <>
            Ses: {ses.token.slice(24)}
            <br />
            Run: {runID}
            <br />
          </>
        )}
      </header>
      {tabs.map((tab) => (
        <TabH page={appPages[tab]} pad="medium" active={page} />
      ))}
      <hr class="tiny-margin secondary" />
      <ExtrasSidebar ses={ses} />
    </nav>
  )
}

// Mobiles and tablets get bottom app bar

export function BottomAppBar({ ses, tabs, page }: PageProps) {
  return (
    <nav
      hx-indicator:inherited={sel(ID.spinner)}
      id={ID.appbar}
      class={`bottom bottom-appbar tabbed max front tiny small-round background no-border glass frosted`}
    >
      {tabs.map((tab) =>
        ses.isMobile ? (
          <TabV page={appPages[tab]} active={page} />
        ) : (
          <TabH page={appPages[tab]} pad="small" active={page} />
        )
      )}
    </nav>
  )
}

// Tablets get icon + text

function TabH({ page, pad, active }: { page: AppPageItem | undefined; pad: BeerSizes; active: string }) {
  if (!page) return null
  const a = active === page.path ? 'active' : ''
  const svg = page.type === 'svg'
  return (
    <a
      class={`${pad}-padding no-border center-align tabs ${a}`}
      hx-get={tabUrl(page.path as GetEpName)}
      hx-push-url={`${page.path}`}
      hx-target={sel(ID.main)}
      hx-swap="outerHTML"
    >
      {svg ? <SvgIcon icon={page.icon} class="large" /> : <i class="large">{page.icon}</i>}
      {page.name}
    </a>
  )
}

// Icon only for mobiles

function TabV({ page, active }: { page: AppPageItem | undefined; active: string }) {
  if (!page) return null
  const a = active === page.path ? 'active' : ''
  return (
    <a
      class={`tiny no-margin small-padding no-border tabs ${a}`}
      hx-get={tabUrl(page.path as GetEpName)}
      hx-push-url={`${page.path}`}
      hx-target={sel(ID.main)}
      hx-swap="outerHTML"
    >
      {page.type === 'svg' ? <SvgIcon icon={page.icon} class="large" /> : <i class="large">{page.icon}</i>}
    </a>
  )
}
