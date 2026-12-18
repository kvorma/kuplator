import { ID, sel } from '@/dom'
import type { PropsWithChildren } from '@kitajs/html'
import type { DeviceClass } from '@/db/types'
import { CameraButton } from '@/htmx/lib/camera'

// Dialogs are native <dialog>s, BeerCSS only styles them (dialog[open]). An opener has data-dialog="#id"
// (local.js opens it with showModal()) and hx-get for the content; code calls openDialog(). They close with
// command="close" / "request-close" buttons, Esc, the back gesture (closedby, dialogHistory in local.js) or
// closeDialog() from code. Not with BeerCSS data-ui / ui(): its .active would outlive a close by the browser.

// Dialog portal anchored into <body>. Its content is reset when it closes.

export function Modal({ DeviceClass }: { DeviceClass: DeviceClass }) {
  const devclass = DeviceClass === 'mobile' ? 'small-padding top' : 'medium-padding extra-width'
  const swapme = (
    <div id={ID.modalForm} data-placeholder>
      Loading..
    </div>
  )
  return (
    <dialog
      id={ID.modal}
      closedby="closerequest"
      class={`modal medium-elevate small-round ${devclass}`}
      hx-on={`close -> insert('into', '${swapme}');`}
    >
      {swapme}
    </dialog>
  )
}

// Use this as wrapper for modals that do not use the form or want to provide your own
// Provides standard naming for content swaps

export function ModalBody({ class: cls, children }: PropsWithChildren<{ class?: string }>) {
  return (
    <div id={ID.modalForm} class={cls}>
      {children}
    </div>
  )
}

// form wrapper: its content scrolls above the buttons

interface FrameProps {
  post?: string
  controls?: JSX.Element
}

// Its max height (app.css, form#modal-form) follows the dialog's: beercss limits a dialog to 80 %, so the
// content scrolls and the buttons stay visible. On mobile the dialog is at the top and nearly full height.

export function ModalForm({ post, controls = <SubmitCancel />, children }: PropsWithChildren<FrameProps>) {
  return (
    <form
      class="responsive vertical"
      id={ID.modalForm}
      name="modalform"
      hx-post={post}
      // close modal after receiving 20x response. Add tiny delay to not startle user (?)
      hx-on={`htmx:finally:request from:self delay:300ms-> if (ctx.response.status < 400) closeDialog('${sel(ID.modal)}');`}
    >
      <div class="scroll">{children}</div>
      <ButtonsRow>{controls}</ButtonsRow>
    </form>
  )
}

// <ButtonsRow contains the delete/cancel/submit etc buttons at bottom of dialog
// <ModalForm controls=<JSX.Element> can be used to customize

export function ButtonsRow({ children }: PropsWithChildren) {
  return <nav class="right-align no-space">{children}</nav>
}

// Various buttons and combinations linked to form and dialog

export function DeleteButton({ msg, post }: { msg: string; post: string }) {
  return (
    <button
      class="transparent error-text"
      type="button"
      hx-confirm={`Delete ${msg}? Please confirm.`}
      hx-post={post}
      // close after the delete, not on click (command="close"): the dialog would close also when the
      // confirm is cancelled. After an error it stays open behind the error snackbar.
      hx-on={`htmx:finally:request from:self -> if (ctx.response?.status < 400) closeDialog('${sel(ID.modal)}');`}
    >
      Delete
    </button>
  )
}

export function MediaButtons({ post }: { post: string }) {
  return (
    <>
      <CameraButton name="camera" post={post} capture="environment" />
      <div class="large-space" />
      <CameraButton name="photos" post={post} />
    </>
  )
}

type ButtonProps = {
  label?: JSX.Element
} & JSX.IntrinsicElements['button']

export function SubmitButton({ label = 'Submit' }: ButtonProps) {
  return (
    <button class="transparent link" type="submit" form={ID.modalForm}>
      {label}
    </button>
  )
}

export function CancelButton({ label = 'Cancel' }: ButtonProps) {
  return (
    <button class="transparent link" type="button" commandfor={ID.modal} command="request-close">
      {label}
    </button>
  )
}

export function PlainButton({ label = 'Button', ...rest }: ButtonProps) {
  return (
    <button class="transparent link" type="button" {...rest}>
      {label}
    </button>
  )
}

export function SubmitCancel({ submit }: { submit?: string }) {
  return (
    <>
      <SubmitButton label={submit} />
      <CancelButton />
    </>
  )
}

export function DeleteClose({ msg, post }: { msg: string; post: string }) {
  return (
    <>
      <DeleteButton msg={msg} post={post} />
      <div class="space max" />
      <CancelButton label="Close" />
    </>
  )
}

export function DeleteSubmitCancel({ msg, post }: { msg?: string; post?: string }) {
  return (
    <>
      {msg && post ? <DeleteButton msg={msg} post={post} /> : null}
      <div class="space max" />
      <SubmitButton />
      <CancelButton />
    </>
  )
}
