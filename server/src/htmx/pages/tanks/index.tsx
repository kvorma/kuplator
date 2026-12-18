import { DualMain, Main } from '@/html/page'
import { MutateHeader } from '@/htmx/lib/partial'
import { EditButton, FillButton, TimerButton } from '@/htmx/lib/controls'
import type { GetProps, HxResult } from '@/htmx/types'
import { MyTanks } from '@/htmx/config'
import { fillItems, FillsList } from '../fills'
import { TankList } from './cards'
import { SelectId } from '@/htmx/lib/inputs'
import { apiGet } from '@/htmx/ctrl/urls'

export async function tanksPage(props: GetProps): Promise<HxResult> {
  const { ses } = props

  // make sure server has data in memory (restart)
  await ses.user.preloadCaches()

  const ongoing = ses.fillState === 'filling'
  const names = [MyTanks, ...ses.user.tankNames]
  const selected = ses.eph.selectedTankId
  const narrow = ses.isMobile
  return {
    ok: true,
    main: narrow ? (
      <Main>
        <TankList {...props} />
      </Main>
    ) : (
      <DualMain>
        <TankList {...props} />
        <FillsList {...props} />
      </DualMain>
    ),
    partial: (
      <MutateHeader
        ses={ses}
        L1={ongoing ? <TimerButton started={ses.user.pers.filling.start} /> : <FillButton count={fillItems} />}
        L2={<SelectId post="tanks" label="Tank" list={names} selected={selected} hidden={ses.isMobile} />}
        L3={null}
        R2={<EditButton name="Tank" dialog={apiGet('tanks', 'edit')} />}
      />
    ),
  }
}
