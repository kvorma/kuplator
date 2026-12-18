import { ID, type DomId } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'
import type { Session } from '@/srvs/session'

// Helpers to utilize hx-partial and insert controls into topbar
// Kita-js is still missing htmx 4 support

declare global {
  namespace JSX {
    interface IntrinsicElements {
      // id and children come from HtmlTag; hx-swap (with a dash) is not type-checked
      'hx-partial': HtmlTag
    }
  }
}

interface PartialProps {
  target: DomId
  swap?: string
}

export function HxPartial({ target, swap = 'innerHTML', children }: PropsWithChildren<PartialProps>) {
  return (
    <hx-partial id={target} hx-swap={swap}>
      {children}
    </hx-partial>
  )
}

// undefined: don't care if occupied or not
// null: clear slot
// <Element>: display this

interface HeaderSetup {
  ses: Session
  L1: JSX.Element | null | undefined
  L2: JSX.Element | null | undefined
  L3: JSX.Element | null | undefined
  R2: JSX.Element | null | undefined
}

export function MutateHeader({ ses, L1, L2, L3, R2 }: HeaderSetup) {
  const l1 = L1 === undefined && ses.fillState !== 'filling' ? null : L1

  return (
    <>
      {l1 !== undefined && <HxPartial target={ID.hspaceL1}>{L1}</HxPartial>}
      {L2 !== undefined && <HxPartial target={ID.hspaceL2}>{L2}</HxPartial>}
      {L3 !== undefined && <HxPartial target={ID.hspaceL3}>{L3}</HxPartial>}
      {R2 !== undefined && <HxPartial target={ID.hspaceR2}>{R2}</HxPartial>}
    </>
  )
}
