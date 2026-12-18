import { ID, sel } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'

//  Dialog portal anchored into current page, opened over #modal by data-dialog / openDialog('#popup'). Its content
//  is reset when it closes.

export function QuickModalPortal({ isMobile }: { isMobile: boolean }) {
  const size = isMobile ? 'small' : 'medium'
  const swapup = (
    <div id={ID.popupForm} data-placeholder>
      Loading..
    </div>
  )
  return (
    <dialog
      id={ID.popup}
      closedby="any"
      class={`modal medium-elevate large-width small-round ${size}-padding`}
      hx-on:close={`insert('into', '${swapup}')`}
    >
      {swapup}
    </dialog>
  )
}

// generic form wrapper - swap into portal
// <QuickForm popup="tanks?op=gasmix">

interface FormProps {
  popup: string
  title: JSX.Element
}

export function QuickForm({ popup, title, children }: PropsWithChildren<FormProps>) {
  return (
    <form
      id={ID.popupForm}
      name="popupform"
      method="dialog"
      hx-post={popup}
      hx-on={`submit from:form -> closeDialog('${sel(ID.popup)}')`}
    >
      <fieldset class="small-padding">
        <legend>{title}</legend>
        {children}
      </fieldset>
      <nav class="right-align no-space">
        <button class="transparent link" type="submit">
          Submit
        </button>
        <button class="transparent link" type="button" commandfor={ID.popup} command="close">
          Cancel
        </button>
      </nav>
    </form>
  )
}
