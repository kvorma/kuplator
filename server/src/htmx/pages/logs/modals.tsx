import { ID } from '@/dom'
import { hxErr, hxOk } from '@/htmx/lib/result'
import type { GetProps, HxResult } from '@/htmx/types'
import { auth, views } from '@/main'
import { QuickForm } from '@/dialogs/popup'
import { Toggle, TextArea, Num, SelectField, Input } from '@/htmx/lib/inputs'
import { DeleteSubmitCancel, MediaButtons, ModalForm } from '@/dialogs/modal'
import { isNonNullish } from 'remeda'
import { toInt } from '@/db/validation'
import { apiPost } from '@/htmx/ctrl/urls'
import { e } from '@/lib/utils'

// Log entry form. op=new gives an empty form, op=edit the entry in ?id=

export function logModal({ params, ses }: GetProps): HxResult {
  const log =
    params.get('op') === 'new'
      ? {
          id: 0,
          skipperId: 0,
          shipId: ses.eph.selectedShip,
          engineHours: undefined,
          fuelUsed: undefined,
          fuelFilled: undefined,
          route: undefined,
          issues: undefined,
          notes: undefined,
        }
      : views.logbook.byId(toInt(params.get('id')) ?? 0)

  if (!log) return hxErr('id')
  ses.eph.photos = []

  // only the skipper (& admin) who wrote the entry gets the Delete button
  const msg = auth.hasPermission(ses.user, log.skipperId, 'admin') ? 'log entry' : undefined
  const buttons = (
    <>
      <MediaButtons post={apiPost('logs', 'media', log.id)} />
      <div class="space max" />
      <DeleteSubmitCancel msg={msg} post={apiPost('logs', 'delete', log.id)} />
    </>
  )
  return hxOk(
    <ModalForm controls={buttons} post={apiPost('logs', log.id ? 'edit' : 'new', log.id)}>
      <fieldset class="small-round">
        <legend>Boat, Engine Hours and Route</legend>
        <nav class="row">
          <SelectField label="Ship" name="select1" list={views.fleetNames} selected={log.shipId} />
          <Num required label="Hours" name="ehours" width="max inputn" val={log.engineHours ?? 0} />
        </nav>
        <Input required label="Route" name="route" size="20" maxlength="100" value={log.route ?? ''} />
      </fieldset>
      <fieldset class="small-round">
        <legend>Fuel used, filled</legend>
        <nav class="row">
          <Num required label="Used" name="fuelu" width="max inputn" val={log.fuelUsed ?? 0} />
          <Num label="Filled" name="fuelf" width="max inputn" val={log.fuelFilled ?? 0} />
        </nav>
      </fieldset>
      <TextArea required label="Log Entry" name="notes" value={log.notes} />
      <TextArea label="Issues/needs action" name="issues" value={log.issues} />
      <nav class="row scroll" id={ID.thumbs}></nav>
    </ModalForm>
  )
}

// Popup to mark the issue of the entry in ?id= open or fixed. The issue text is the author's and shown
// read-only here; the fixer writes what was done into the fix note

export function fixPopup({ params }: GetProps): HxResult {
  const log = views.logbook.byId(toInt(params.get('id')) ?? 0)
  if (!log) return hxErr('id')
  return hxOk(
    <QuickForm title="Update issue status" popup={apiPost('logs', 'fix', log.id)}>
      <Toggle label="Open / Fixed" name="fixed" checked={isNonNullish(log.fixedAt)} on="build" off="dangerous" />
      <p class="small-text">{e`${log.issues}`}</p>
      <TextArea label="What was done" name="fixnote" value={log.fixNote} />
    </QuickForm>
  )
}
