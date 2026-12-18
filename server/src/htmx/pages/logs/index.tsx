import { Column, DualMain, Main } from '@/html/page'
import { AddButton } from '@/htmx/lib/controls'
import { SelectId, SelectStr } from '@/htmx/lib/inputs'
import { MutateHeader } from '@/htmx/lib/partial'
import type { GetProps, HxResult } from '@/htmx/types'
import { apiGet, apiPost } from '@/htmx/ctrl/urls'
import { LiveFilter } from '@/htmx/lib/cards'
import { Issues } from './issues'
import { Logbook } from './cards'
import { views } from '@/main'
import { ID, sel } from '@/dom'

export async function logsPage({ ses }: GetProps): Promise<HxResult> {
  const selected1 = ses.eph.selectedShip
  const selected2 = ses.eph.selectedIssues
  const sel2list = ses.isMobile ? ['Open', 'All', '---', 'Logs'] : ['Open', 'All']
  const sel2label = ses.isMobile ? 'Category' : 'Issues'

  return {
    ok: true,
    main: ses.isMobile ? (
      <Main>
        <Column id="1">
          <LiveFilter v1={selected1} v2={selected2} />
          <Issues ses={ses} />
          <Logbook ses={ses} />
        </Column>
      </Main>
    ) : (
      <DualMain>
        <Column id="1">
          <LiveFilter v1={selected1} v2={selected2} />
          <Logbook ses={ses} />
        </Column>
        <Column id="2">
          <Issues ses={ses} />
        </Column>
      </DualMain>
    ),
    partial: (
      <MutateHeader
        ses={ses}
        L1={undefined}
        L2={<SelectId label="Boat" list={views.fleetNames} selected={selected1} post="logs" />}
        L3={
          <SelectStr
            label={sel2label}
            list={sel2list}
            selected={selected2}
            hx-post={apiPost('logs', 'select2')}
            hx-target={sel(ID.column1)}
            hx-swap="outerHTML"
            launch={ses.isMobile ? apiGet('logs', 'new') : undefined}
          />
        }
        R2={ses.isMobile ? null : <AddButton name="Log Entry" dialog={apiGet('logs', 'new')} />}
      />
    ),
  }
}
