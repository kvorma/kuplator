import { gases, locations } from '@/db/schemas/schema'
import { DeleteSubmitCancel, ModalForm, SubmitCancel } from '@/dialogs/modal'
import { hxErr, hxOk } from '@/htmx/lib/result'
import { Input, Num, Radio, Slider, Store, TextArea } from '@/htmx/lib/inputs'
import type { HxResult, GetProps } from '@/htmx/types'
import { fmtDate } from '@/lib/utils'
import { logger } from '@/lib/logger'
import { QuickForm } from '@/dialogs/popup'
import { toInt } from '@/db/validation'
import { apiPost } from '@/htmx/ctrl/urls'

// Tank form. op=new gives an empty form, op=edit the tank in ?id= or the one of the header select (select1, sent
// by EditButton), an empty form for 0 (nothing selected)

export function tanksModal({ ses, params }: GetProps): HxResult {
  const id =
    params.get('op') === 'new' ? 0 : (toInt(params.get('id')) ?? toInt(params.get('select1')) ?? ses.eph.selectedTankId)
  logger.debug('tank form, id:', id)

  const tank = id
    ? ses.user.getTankById(id)
    : {
        gasmix: 'Air',
        inspectionDue: undefined,
        label: '',
        location: 'kammio',
        measuredAt: undefined,
        meta: '',
        ownerId: 0,
        pressureFilled: 0,
        pressureRated: 232,
        type: 'Air',
        volume: 24,
      }
  if (!tank) return hxErr('id')

  const inspectBy = tank.inspectionDue ? fmtDate(tank.inspectionDue, 'YYYY-MM-DD') : undefined
  const post = apiPost('tanks', id ? 'edit' : 'new')
  const buttons = id ? <DeleteSubmitCancel msg={tank.label} post={apiPost('tanks', 'delete', id)} /> : <SubmitCancel />
  return hxOk(
    <ModalForm controls={buttons} post={post}>
      <Store data={id} />
      <fieldset class="small-round max-w">
        <legend>Name, volume, Pressure, Gas designation</legend>
        <Input required label="Name" name="name" size="20" maxlength="30" value={tank.label} />
        <nav class="row">
          <Num label="Volume" name="volume" max={99} val={tank.volume} />
          <Num label="Rated pressure" name="pressurer" max={500} val={tank.pressureRated} />
        </nav>
        <Radio name="type" options={gases.enumValues} selected={tank.type} />
        <nav class="row">
          <Input label="gasmix" name="gasmix" size="10" maxlength="30" value={tank.gasmix ?? ''} />
          <Num label="Pressure" name="pressuref" max={500} val={tank.pressureFilled ?? 0} />
        </nav>
      </fieldset>
      <fieldset class="small-round maxwidth">
        <legend>Location, Inspection valid, Notes</legend>
        <Radio name="location" options={locations.enumValues} selected={tank.location} />
        <Input
          required
          label="Next inspection"
          name="inspect"
          type="date"
          min="2000-01-01"
          max="2099-12-31"
          placeholder="2020-12-02"
          value={inspectBy}
        />
        <TextArea label="Notes" name="notes" value={tank.meta} />
      </fieldset>
    </ModalForm>
  )
}

// Quick edit popups, opened from the icons on a tank card

function tankFromId({ ses, params }: GetProps) {
  const id = toInt(params.get('id'))
  return id ? ses.user.getTankById(id) : undefined
}

export function gasmixPopup(props: GetProps): HxResult {
  const tank = tankFromId(props)
  if (!tank) return hxErr('id')
  return hxOk(
    <QuickForm title="Set current gasmix" popup={apiPost('tanks', 'gasmix')}>
      <Store data={tank.id} />
      <Input submit label="Gasmix" name="gasmix" maxlength="30" value={tank.gasmix ?? ''} />
      <Slider label="Pressure" name="pressure" min="10" max="330" step="5" value={String(tank.pressureFilled)} />
    </QuickForm>
  )
}

export function metaPopup(props: GetProps): HxResult {
  const tank = tankFromId(props)
  if (!tank) return hxErr('id')
  return hxOk(
    <QuickForm title="Update notes" popup={apiPost('tanks', 'meta')}>
      <Store data={tank.id} />
      <TextArea label="Notes" name="meta" value={tank.meta} />
    </QuickForm>
  )
}
