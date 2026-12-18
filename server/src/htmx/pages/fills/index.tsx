import { ID, sel } from '@/dom'
import { Main } from '@/html/page'
import { MutateHeader } from '@/htmx/lib/partial'
import type { GetProps, HxResult } from '@/htmx/types'
import { MyTanks } from '@/htmx/config'
import { FillsCards } from './cards'
import { FillsTable } from './table'
import { SelectId } from '@/htmx/lib/inputs'
import { FillButton, TimerButton } from '@/htmx/lib/controls'

export async function fillsPage(props: GetProps): Promise<HxResult> {
  const { ses } = props

  await ses.user.preloadCaches()

  const names = [MyTanks, ...ses.user.tankNames]
  const selected = ses.eph.selectedTankId
  const filling = ses.user.pers.filling
  const ongoing = filling.state === 'filling'

  return {
    ok: true,
    main: (
      <Main>
        <FillsList {...props} />
      </Main>
    ),
    partial: (
      <MutateHeader
        ses={ses}
        L1={ongoing ? <TimerButton started={filling.start} /> : <FillButton count={fillItems} />}
        L2={<SelectId post="tanks" label="Tank" list={names} selected={selected} />}
        L3={null}
        R2={null}
      />
    ),
  }
}

// the fills of FillsList (cards or table rows, column 2): counted in the label of the tank select
export const fillItems = `${sel(ID.column2)} :is(.hcard, .hrow)`

export function FillsList(props: GetProps) {
  return props.ses.user.prefs.modes.view === 'card' ? <FillsCards {...props} /> : <FillsTable {...props} />
}
