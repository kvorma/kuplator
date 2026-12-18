import { ID, sel } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'
import { SvgButton, SvgIcon, type IconName } from '@/htmx/lib/svgicons'
import { apiPost } from '@/htmx/ctrl/urls'
import type { BeerSizes } from '../types'

// the selects in the header
const select1 = sel(ID.select1)
const select2 = sel(ID.select2)

interface ListProps {
  count?: boolean
}

// One click listener for the whole list: a card with data-modal (HCard) opens it in #modal, unless the click
// was on a link or a button of the card, which have their own action. Not data-dialog / hx-get on each card: one
// listener for the list, and a link in the card must not open the card's dialog.
const openCard = `click -> const t = event.target, li = t.closest('li[data-modal]');
  if (li && !t.closest('a, button')) {
    openDialog('${sel(ID.modal)}', li.dataset.modal, '${sel(ID.modalForm)}');
  }`

export function List({ count, children }: PropsWithChildren<ListProps>) {
  return (
    <ul class={`list${count ? ' hcards' : ''}`} hx-on={openCard}>
      {children}
    </ul>
  )
}

interface RowProps {
  icon: IconName
  tip?: string
  iclass?: string | undefined
  popup?: string | undefined
  multi?: boolean // text that wraps to several lines (notes), otherwise one line that scrolls
}

// a card row: icon and text. The icon is a button (with tip) only when it opens a popup,
// otherwise a plain icon (lighter: no button, tooltip or hx- attributes).
export function Row({ icon, tip, popup, iclass, multi, children }: PropsWithChildren<RowProps>) {
  const cls = 'max tiny-line ' + (multi ? 'wrap' : 'row scroll small-gap')
  return (
    <div class="min">
      <div class="row">
        {popup ? (
          <SvgButton icon={icon} tip={tip ?? ''} popup={popup} class={iclass} />
        ) : (
          <SvgIcon icon={icon} class={`small rowicon${iclass ? ' ' + iclass : ''}`} />
        )}
        <div class={cls}>{children}</div>
      </div>
    </div>
  )
}

// Large displays have two columns of cards: tank + fills or compressor + service records (work)
// Selecting tank / compressor by clicking card or from select menu filters fills/work list

export interface CardProps {
  pad?: BeerSizes
}
export interface RCardProps extends CardProps {
  visible?: boolean
  id: number
  post: 'tanks' | 'comps'
}
export interface HCardProps extends CardProps {
  tag1?: string | number
  tag2?: string | number
  modal?: string
}

// basic card container.

export function Card({ pad = 'tiny', children }: PropsWithChildren<CardProps>) {
  return (
    <article class={`card glass background no-border max small-round medium-elevate ${pad}-padding`}>
      {children}
      <label class="absolute bottom right hcard-total"></label>
    </article>
  )
}

// Filtering of cards (HCard) and table rows (.hrow) by the selects in the header.
//
// The cards and rows only carry data: data-tag1 (compared with #select1) and data-tag2 (#select2).
// One <style> element per page holds the css rule that hides what does not match, and ONE hx-live
// expression rewrites that rule when a select changes. The browser does the matching.
//
// Do not give each card or row an hx-live of its own: hx-live re-runs every expression on the
// page after any DOM change or input, so the cost grows with the number of rows.
//
// filterCss() and its helpers exist twice: here for the first render, and in public/js/local.js for the
// updates in the browser. Keep the two the same.
//   v1: value of #select1, '0' = no filter        v2: value of #select2, 'All' or '0' = no filter
//   a card or row without the tag is not filtered by that select

export function filterCss(v1?: string | number, v2?: string | number): string {
  const t1 = filterTag(1, v1)
  const t2 = filterTag(2, v2)
  let css = ''
  if (t1) css += `:is(.hcard, .hrow)[data-tag1]:not(${t1}) { display: none } `
  if (t2) css += `:is(.hcard, .hrow)[data-tag2]:not(${t2}) { display: none } `
  // NoCard shows when its list has no card left (a table has its "Total: 0" instead)
  return css + `.list:not(:has(> .hcard${filterMatch(v1, v2)})) > .nocard { display: flex }`
}

// [data-tag<n>="v"], or '' when v is no filter ('0', or 'All' for select2)
function filterTag(n: 1 | 2, v?: string | number): string {
  return v === undefined || String(v) === '0' || (n === 2 && v === 'All') ? '' : `[data-tag${n}="${v}"]`
}

// selector suffix for the cards / rows that filterCss leaves shown: without the tag, or with the selected one
function filterMatch(v1?: string | number, v2?: string | number): string {
  const t1 = filterTag(1, v1)
  const t2 = filterTag(2, v2)
  return (t1 && `:is(:not([data-tag1]), ${t1})`) + (t2 && `:is(:not([data-tag2]), ${t2})`)
}

// hx-live expression: the number of elements matching sel that the selects leave shown (countShown in local.js).
// It matches the data-tags with a selector, so it costs no style or layout work. sel is one selector, not a list:
// the match is appended to it.

export function liveCount(sel: string): string {
  return `countShown(${JSON.stringify(sel)}, q('${select1}').value, q('${select2}').value)`
}

// Put one of these on a page that has HCards or .hrow rows. v1 / v2: the current selections

export function LiveFilter({ v1, v2 }: { v1?: string | number; v2?: string | number }) {
  return <style hx-live:text={`filterCss(q('${select1}').value, q('${select2}').value)`}>{filterCss(v1, v2)}</style>
}

// shown when all HCards of its list are hidden or there are none (see filterCss)

export function NoCard({ children }: PropsWithChildren) {
  return (
    <li class="nocard small-padding">
      <Card> {children}</Card>
    </li>
  )
}

// left column "radio card" - controls which right column cards are visible. State kept in
// left select element (#select1). Clicking Rcard will hide Hcards having different tag.
// "data-selected" is given to active

export function RCard({ id, visible, post, children }: PropsWithChildren<RCardProps>) {
  return (
    <li
      class={`rcard small-padding ${visible ? 'rhcard' : ''}`}
      hx-post={apiPost(post, 'select1')}
      hx-vals={`js:{select1: q('${select1}').value}`}
      // scroll only when the card becomes selected: the expression runs again on every DOM change
      hx-live={`if (q('${select1}').value === '${id}') {
  if (!data.selected) this.scrollIntoView({ behavior: 'smooth', block: 'center' });
  data.selected = true
} else { delete data.selected }`}
      hx-on:click={`q('${select1}').value = (q('${select1}').value === '${id}') ? '0' : '${id}'`}
    >
      <Card>{children}</Card>
    </li>
  )
}

// card that is shown or hidden by the selects #select1 (tag1) and / or #select2 (tag2).
// The page needs a <LiveFilter> for that. With `modal`, a click on the card opens it in #modal (the <List>
// listener above).

export function HCard({ tag1, tag2, modal, children }: PropsWithChildren<HCardProps>) {
  return (
    <li class="hcard small-padding" data-tag1={tag1 || undefined} data-tag2={tag2 || undefined} data-modal={modal}>
      <Card>{children}</Card>
    </li>
  )
}
