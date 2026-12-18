import { hxErr, hxOk } from '@/htmx/lib/result'
import { views } from '@/main'
import { QuickForm } from '@/dialogs/popup'
import { Input, Num, Radio, RadioId, Store, TextArea } from '@/htmx/lib/inputs'
import { services } from '@/db/schemas/schema'
import type { GetProps, HxResult } from '@/htmx/types'
import { toInt } from '@/db/validation'
import { ModalForm } from '@/dialogs/modal'
import { apiPost } from '@/htmx/ctrl/urls'

// Quick edit popups, opened from the icons on a compressor card

export function hoursPopup({ params }: GetProps): HxResult {
  const comp = views.compressors.byId(toInt(params.get('id')) ?? 0)
  if (!comp) return hxErr('id')
  return hxOk(
    <QuickForm title="Set compressor hours" popup={apiPost('comps', 'hours')}>
      <Store data={comp.id} />
      <Input submit label="Hours" name="hours" type="number" value={String(comp.hours)} />
    </QuickForm>
  )
}

export function metaPopup({ params }: GetProps): HxResult {
  const comp = views.compressors.byId(toInt(params.get('id')) ?? 0)
  if (!comp) return hxErr('id')
  return hxOk(
    <QuickForm title="Edit compressor description" popup={apiPost('comps', 'meta')}>
      <Store data={comp.id} />
      <TextArea label="Notes" value={comp.meta} name="meta" />
    </QuickForm>
  )
}

// Service record form: the record in ?id=, or an empty form without id

export function serviceModal({ params, ses }: GetProps): HxResult {
  const id = toInt(params.get('id'))
  const work = id
    ? views.maintenance.byId(id)
    : { compressorId: ses.eph.selectedCompId || 1001, type: 'filter', hours: 0, interval: 0, notes: '' }
  if (!work) return hxErr('id')

  const compressors = views.compressorNames
  return hxOk(
    <ModalForm post={apiPost('comps', 'work')}>
      <Store data={id ?? 0} />
      <fieldset class="small-round">
        <legend>Compressor and service type</legend>
        <RadioId name="compressor" options={compressors} selected={work.compressorId} />
        <Radio name="service" options={services.enumValues} selected={work.type} />
      </fieldset>
      <fieldset class="small-round">
        <legend>Compressor Hours, Next service</legend>
        <div class="row">
          <Num required label="Hours" name="hours" size="5" val={work.hours} />
          <Num label="Interval" name="interval" size="5" val={work.interval ?? 0} />
        </div>
      </fieldset>
      <TextArea label="Service Notes" name="notes" required value={work.notes} />
    </ModalForm>
  )
}
