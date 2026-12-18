import { ID, sel } from '@/dom'
import { fmtTimer } from '@/lib/utils'
import { apiGet } from '../ctrl/urls'
import { liveCount } from './cards'

// Buttons for the topbar

// the selects in the header
const select1 = sel(ID.select1)

export function AddButton({ name, dialog }: { name: JSX.Element; dialog: string }) {
  return (
    <button
      class="medium transparent border small-elevate"
      hx-get={dialog}
      hx-target={sel(ID.modalForm)}
      hx-swap="outerHTML"
      data-dialog={sel(ID.modal)}
    >
      <i>add_circle</i>
      <span>{name}</span>
    </button>
  )
}

// Edits the item of the header select (#select1), new when it is 0: the select's value goes with the GET, so the
// form is the one this tab shows (two tabs of one login share the session)

export function EditButton({ name, dialog }: { name: JSX.Element; dialog: string }) {
  return (
    <button
      class="medium transparent border small-elevate"
      hx-get={dialog}
      hx-include={select1}
      hx-target={sel(ID.modalForm)}
      hx-swap="outerHTML"
      data-dialog={sel(ID.modal)}
    >
      <span hx-live:hidden={`q('${select1}').value !== '0'`}>
        <i>add_circle</i>
      </span>
      <span hx-live:hidden={`q('${select1}').value === '0'`}>
        <i>edit</i>
      </span>
      <span>{name}</span>
    </button>
  )
}

export function FillButton({ count }: { count?: string }) {
  // count: css selector of the fills (cards or table rows). The number shown by the selects replaces "Fill":
  // one hx-live expression (liveCount), it runs again after every DOM change
  const live = count ? liveCount(count) : undefined
  return (
    <button
      id={ID.timerButton}
      name="fillbutton"
      type="button"
      class="medium transparent border small-elevate"
      hx-get={apiGet('fills', 'select')}
      hx-target={sel(ID.modalForm)}
      hx-swap="outerHTML"
      data-dialog={sel(ID.modal)}
    >
      <img class="responsive tiny-padding" src="/public/icons/coltri.webp" alt="air compressor" />
      <span hx-live:text={live}>Fill</span>
    </button>
  )
}

export function TimerButton({ started }: { started: number }) {
  return (
    <button
      name="fillbutton"
      id={ID.timerButton}
      type="button"
      class="medium tertiary border small-elevate"
      hx-get={apiGet('fills', 'new')}
      hx-target={sel(ID.modalForm)}
      hx-swap="outerHTML"
      data-dialog={sel(ID.modal)}
    >
      <img class="responsive" src="/public/icons/coltri.webp" alt="air compressor" />
      <span
        data-started={started}
        hx-on="every 1s -> let s = Math.round((Date.now() - Number(data.started))/1000); 
                 this.textContent = `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`"
      >
        {fmtTimer(Date.now() - started)}
      </span>
    </button>
  )
}
