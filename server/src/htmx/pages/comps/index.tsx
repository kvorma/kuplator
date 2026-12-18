import { MutateHeader } from '@/htmx/lib/partial'
import type { GetProps, HxResult } from '@/htmx/types'
import { views } from '@/main'
import { EveryItem } from '@/htmx/config'
import { Main, DualMain } from '@/html/page'
import { Services } from './services'
import { Compressors } from './cards'
import { AddButton } from '@/htmx/lib/controls'
import { SelectStr, SelectId } from '@/htmx/lib/inputs'
import { services } from '@/db/schemas/schema'
import { apiGet } from '@/htmx/ctrl/urls'

export async function compsPage(props: GetProps): Promise<HxResult> {
  const names = [EveryItem, ...views.compressorNames]
  const selected = props.ses.eph.selectedCompId
  const narrow = props.ses.isMobile
  const srvs = ['All', ...services.enumValues]

  return {
    ok: true,
    main: narrow ? (
      <Main>
        <Services {...props} />
      </Main>
    ) : (
      <DualMain>
        <Compressors {...props} />
        <Services {...props} />
      </DualMain>
    ),
    partial: (
      <MutateHeader
        ses={props.ses}
        L1={undefined}
        L2={<SelectId post="comps" label="Compressor" list={names} selected={selected} />}
        L3={
          <SelectStr label="Service" list={srvs} selected="All" launch={narrow ? apiGet('comps', 'work') : undefined} />
        }
        R2={narrow ? null : <AddButton name="Service" dialog={apiGet('comps', 'work')} />}
      />
    ),
  }
}
