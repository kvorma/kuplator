import { ButtonsRow, CancelButton, ModalBody } from '@/dialogs/modal'
import { FieldSet, Store } from './inputs'
import type { PropsWithChildren } from '@kitajs/html'

// JSX for active searchbox - will post on every keypress and display swap in a table.
// Extra parameters go to <input> and {children} may contain <thead>. POST response
// should contain <tr>'s

type ActiveSearchProps = {
  isMobile: boolean
  title: string
  data?: string | number
  post: string
} & JSX.IntrinsicElements['input']

export function ActiveSearch({ children, ...props }: PropsWithChildren<ActiveSearchProps>) {
  return (
    <ModalBody>
      <SearchCore {...props}>{children}</SearchCore>
      <ButtonsRow>
        <CancelButton label="close" />
      </ButtonsRow>
    </ModalBody>
  )
}

export function SearchCore({ isMobile, title, data, post, children, ...rest }: PropsWithChildren<ActiveSearchProps>) {
  return (
    <>
      {data && <Store data={data} />}
      <div class="field large prefix round fill no-elevate">
        <i class="front">search</i>
        <input
          type="search"
          name="search"
          autofocus={!isMobile} // keystaff covers the form buttons
          autocapitalize="off"
          hx-post={post}
          hx-trigger="input changed delay:200ms, keyup[key === 'Enter'], load"
          hx-vals="js:{key: ctx.sourceEvent?.key}"
          hx-target="#s-results"
          class="surface-variant"
          {...rest}
        />
      </div>
      <div class="space" />
      <div class="fit-w">
        <FieldSet label={title} class="medium-height small-round">
          <table class="stripes">
            <thead class="fixed">{children}</thead>
            <tbody id="s-results"></tbody>
          </table>
        </FieldSet>
      </div>
    </>
  )
}

export function searchResults<T>(limit: number, found: T[], jsx: (item: T, index: number) => JSX.Element) {
  const n = found.length
  if (!n) {
    return (
      <tr>
        <td>no matches</td>
      </tr>
    ) as string
  }
  return (
    <>
      {found.slice(0, limit).map((k, i) => jsx(k, i))}
      {n > limit && (
        <tr>
          <th colspan="5">
            showing first {limit} entries from {n}
          </th>
        </tr>
      )}
    </>
  ) as string
}
