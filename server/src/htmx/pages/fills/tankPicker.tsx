import { ID, sel } from '@/dom'
import { apiPost } from '@/htmx/ctrl/urls'
import { SearchCore, searchResults } from '@/htmx/lib/activeSearch'
import { hdr, hxErr, hxOk } from '@/htmx/lib/result'
import type { PostProps, HxResult, GetProps } from '@/htmx/types'
import { byName, contains } from '@/lib/names'
import { e } from '@/lib/utils'
import { views } from '@/main'
import { toInt } from '@/db/validation'
import { GUEST, REMOVED, URMAS } from '@/db/ids'
import { ButtonsRow, CancelButton, ModalBody } from '@/dialogs/modal'
import { TimerButton } from '@/htmx/lib/controls'
import { Radio } from '@/htmx/lib/inputs'
import { isTankPools, tankPools } from '@/types'
import type { Session } from '@/srvs/session'
import { FillTank } from './modals'

// The tank picker opens two ways (the mode travels in the requests as ?mode=):
//
// - start: <FillButton> -> GET fills?op=select. The picker fills the modal. Picking a tank starts the
//   fill timer (<TimerButton>, which opens the fill form) and closes the modal.
// - form: "Find tank" in the fill form -> GET fills?op=reselect. The picker opens in the popup dialog,
//   stacked on top of the form. Picking a tank swaps only the form's tank (<FillTank>: legend and hidden
//   tankid) and closes the popup; Cancel closes the popup. Either way the form keeps what was typed in it.
//   The same for a new fill and an edit: nothing is stored on the server, the timer is not touched.

type PickMode = 'start' | 'form'

const toPickMode = (params: URLSearchParams): PickMode => (params.get('mode') === 'form' ? 'form' : 'start')
const withMode = (url: string, mode: PickMode) => `${url}&mode=${mode}`

// the element that holds the picker, and the dialog around it
const frame = (mode: PickMode) => (mode === 'start' ? ID.modalForm : ID.popupForm)
const dialog = (mode: PickMode) => (mode === 'start' ? ID.modal : ID.popup)

export async function tankPicker({ params, ses }: GetProps): Promise<HxResult> {
  const op = params.get('op')
  if (op !== 'select' && op !== 'reselect') return hxErr('form')
  return hxOk(<Picker ses={ses} mode={op === 'select' ? 'start' : 'form'} />)
}

function Picker({ ses, mode }: { ses: Session; mode: PickMode }) {
  const body = (
    <>
      <SearchCore
        isMobile={ses.isMobile}
        title="Click tank name to select it"
        placeholder="Owner or tank name"
        post={withMode(apiPost('fills', 'search'), mode)}
      >
        <th>Owner name</th>
        <th>Tank name</th>
      </SearchCore>
      <ButtonsRow>
        <form
          hx-post={withMode(apiPost('fills', 'pool'), mode)}
          hx-target={sel(frame(mode))}
          hx-swap="outerHTML"
          hx-trigger="change" // not click: a click on the label comes before the radio is checked
        >
          <Radio name="pool" options={tankPools} selected={ses.eph.searchMode} size="large" />
        </form>
        <div class="max space" />
        {mode === 'start' ? (
          <CancelButton />
        ) : (
          // back to the form below
          <button class="transparent link" type="button" commandfor={ID.popup} command="close">
            Cancel
          </button>
        )}
      </ButtonsRow>
    </>
  )
  return mode === 'start' ? <ModalBody>{body}</ModalBody> : <div id={ID.popupForm}>{body}</div>
}

export async function searchTanks({ form, params, ses }: PostProps): Promise<HxResult> {
  const term = form.get('search')
  if (typeof term !== 'string') return hxErr('form')

  const mode = toPickMode(params)
  // the pool, then the search term: every pool can grow past the 10 rows shown
  const pool = ses.eph.searchMode
  const found = views.registry.list
    .filter((t) => {
      if (t.id === REMOVED) return false
      if (pool === 'own') return t.ownerId === ses.user.id
      if (pool === 'rental') return t.ownerId === URMAS
      if (pool === 'guest') return t.id === GUEST
      return true
    })
    .filter((t) => contains(t.label, term) || contains(t.owner, term))
    .toSorted((a, b) => (pool === 'own' ? byName(a.label, b.label) : byName(a.owner, b.owner)))

  // start: the timer button takes the place of the fill button. form: the tank of the form is replaced.
  // The dialog closes after the swap (closing it first would empty it, this row with it).
  const target = mode === 'start' ? ID.timerButton : ID.fillTank
  const close = `htmx:finally:request from:self -> if (ctx.response?.status < 400) closeDialog('${sel(dialog(mode))}');`

  return hxOk(
    searchResults(10, found, (k, i) => (
      <tr
        hx-post={withMode(apiPost('fills', 'tank', k.id), mode)}
        hx-target={sel(target)}
        hx-swap="outerHTML"
        hx-on={close}
      >
        <td class={`${i === 0 ? 'bold ' : ''}link`}>{e`${k.owner}`}</td>
        <td class={`${i === 0 ? 'bold ' : ''}link`}>{e`${k.label}`}</td>
      </tr>
    ))
  )
}

export async function selectPool({ form, params, ses }: PostProps): Promise<HxResult> {
  const pool = form.get('pool')
  if (!isTankPools(pool)) return hxErr('form')
  ses.eph.searchMode = pool
  return hxOk(<Picker ses={ses} mode={toPickMode(params)} />) // reload picker
}

export async function pickTank({ params, ses }: PostProps): Promise<HxResult> {
  const tankId = toInt(params.get('id'))
  if (!tankId || tankId === REMOVED || !views.registry.byId(tankId)) return hxErr('id')

  if (toPickMode(params) === 'form') return hxOk(<FillTank tankId={tankId} />)

  const now = Date.now()
  ses.user.pers.filling = { state: 'filling', start: now, tankId }
  return hxOk(<TimerButton started={now} />, hdr.message('started recording fill'))
}
