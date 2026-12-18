import { ID, sel } from '@/dom'
import { ModalForm, SubmitCancel } from '@/dialogs/modal'
import { hxErr } from '@/htmx/lib/result'
import { DateTime, Input, Num, Radio, RadioId, Slider, Store, TextArea } from '@/htmx/lib/inputs'
import type { GetProps, HxResult } from '@/htmx/types'
import { logger, views } from '@/main'
import { gases } from '@/db/schemas/schema'
import { toInt } from '@/db/validation'
import { apiGet, apiPost } from '@/htmx/ctrl/urls'
import { e } from '@/lib/utils'
import { FillButton } from '@/htmx/lib/controls'
import { HxPartial } from '@/htmx/lib/partial'

// the standard submit/cancel buttons and "Find tank", which opens the tank picker in the popup
// dialog on top of the form (tankPicker.tsx). A picked tank replaces <FillTank>, the rest of the form stays.

const buttonsRow = (
  <>
    <button
      class="transparent link"
      type="button"
      hx-get={apiGet('fills', 'reselect')}
      hx-target={sel(ID.popupForm)}
      hx-swap="outerHTML"
      data-dialog={sel(ID.popup)}
    >
      Find tank
    </button>
    <div class="max space" />
    <SubmitCancel />
  </>
)

// The tank of the fill form: its name as the legend and its id in the hidden field tankid.
// The tank picker swaps it (id fillTank).

export function FillTank({ tankId }: { tankId: number }) {
  const tank = views.registry.byId(tankId)
  return (
    <legend id={ID.fillTank}>
      {tank ? e`${tank.label} (${tank.owner})` : 'No tank selected: use Find tank'}
      <Store name="tankid" data={tankId} />
    </legend>
  )
}

// Fill form. op=new gives an empty form for the tank of the fill timer, op=edit the fill in ?id=.
// The timer keeps running until a new fill is saved (saveFill): a cancelled form can be opened again.

export async function fillsModal({ params, ses }: GetProps): Promise<HxResult> {
  // the form can be opened from any page (fill timer): after a server restart the own tanks may not be loaded yet
  await ses.user.preloadCaches()
  const op = params.get('op')
  const isNew = op === 'new'
  const id = isNew ? 0 : (toInt(params.get('id')) ?? 0)

  const tankId = isNew ? ses.user.pers.filling.tankId : 0
  logger.debug('fill form, op, tankId:', op, tankId)

  // 'stop' the timer reappearing. HxPartial going with the payload swaps it away
  ses.user.pers.filling.state = 'idle'
  const started = ses.user.pers.filling.start
  const fill = isNew
    ? {
        // prefilled with the latest known hours; picking another compressor in the form changes it
        compressorHours: ses.eph.selectedCompId ? views.compressorHours(ses.eph.selectedCompId) : undefined,
        compressorId: ses.eph.selectedCompId,
        gas: 'Air',
        gasmix: '',
        hours: undefined,
        notes: '',
        pressure: undefined,
        tankId,
        startedAt: started ? new Date(started) : new Date(),
      }
    : ses.user.getFillById(id)

  if (!fill) return hxErr('id')

  const compressors = views.compressorNames

  return {
    ok: true,
    main: (
      <ModalForm controls={buttonsRow} post={apiPost('fills', isNew ? 'new' : 'edit')}>
        <fieldset class="small-round fit-w">
          <Store data={id} />
          <FillTank tankId={fill.tankId} />
          <nav class="row">
            <DateTime value={fill.startedAt} />
          </nav>
          {isNew ? (
            <RadioId
              name="compressor"
              options={compressors}
              selected={fill.compressorId}
              data={(c) => views.compressorHours(c.id)}
              onchange="this.closest('form').elements.hours.placeholder = event.target.dataset.value"
            />
          ) : (
            <RadioId name="compressor" options={compressors} selected={fill.compressorId} />
          )}
          <Radio name="gas" options={gases.enumValues} selected={fill.gas} />
        </fieldset>
        <fieldset class="small-round">
          <legend>Pressure, Compressor Hours, Gasmix</legend>
          <Slider label="Pressure" name="pressure" min="100" max="330" step="10" value={String(fill.pressure ?? 200)} />
          <div class="row">
            <Num
              required
              label="Hours"
              name="hours"
              width="max inputn"
              // a new fill shows the latest known hours as a hint only: they must be typed
              val={isNew ? undefined : (fill.compressorHours ?? undefined)}
              placeholder={String(fill.compressorHours ?? 0)}
            />
            <Input label="Gasmix" name="gasmix" maxlength="30" size="10" value={fill.gasmix ?? ''} />
          </div>
        </fieldset>
        <TextArea label="Fill Notes" name="notes" value={fill.notes} />
      </ModalForm>
    ) as string,
    partial: (
      <HxPartial target={ID.timerButton} swap="outerHTML">
        <FillButton />
      </HxPartial>
    ),
  }
}
