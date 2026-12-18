// DOM ids that are referenced from somewhere else: another component, an hx-on / hx-live
// script, a response header, public/js/local.js or public/css/*.css.
//
//   <main id={ID.main}>                        the element
//   hx-target={sel(ID.main)}                   a reference to it: '#main'
//   hx-on={`... q('${sel(ID.select1)}') ...`}
//
// Rules (checked by `bun run check:dom`, see utils/check-dom.ts):
//   - an element gets an id only when something needs to find it
//   - an id used across files is listed here. css cannot import this file: it uses the same
//     names as plain text and the check compares them with this list. local.js has no ids
//     of its own, its functions get selectors as arguments
//   - an id used only inside one file (a target next to its form) stays local
//   - one id may be on a different element on each page or dialog, as long as only one of them is in the
//     DOM at a time: tableTotal (four tables), wait (two public pages), the local `results` (two admin dialogs)
//   - form fields get a local id from their name (fieldId() in htmx/lib/inputs.tsx: 'f-notes'),
//     only for <label for>. Refer to a field by name: `${sel(ID.modal)} input[name=email]`
//
// This file must not import anything from the app: everything else imports it.

export const ID = {
  // page frame (html/page.tsx, html/appbar.tsx, html/topbar.tsx)
  app: 'app', //                 swap target between the public and the signed-in pages
  main: 'main', //               swap target of a tab switch and of a refresh
  column1: 'column1', //         swap targets of the selects in the header
  column2: 'column2',
  appbar: 'appbar', //           replaced with <hx-partial> on a tab switch
  spinner: 'spinner', //         hx-indicator (the logo in the header)
  hspaceL1: 'hspaceL1', //       slots in the header, filled with <hx-partial>
  hspaceL2: 'hspaceL2',
  hspaceL3: 'hspaceL3',
  hspaceR2: 'hspaceR2',

  // the selects in the header: the cards, table rows and buttons follow their value
  select1: 'select1',
  select2: 'select2',

  // dialogs (dialogs/*.tsx): native, opened by data-dialog / openDialog() (local.js)
  modal: 'modal',
  modalForm: 'modal-form', //    swap target inside the modal
  popup: 'popup',
  popupForm: 'popup-form', //    swap target inside the popup
  logout: 'dialog-logout',
  palette: 'dialog-palette',
  sidemenu: 'dialog-sidemodal',

  // snackbars (html/snackbar.tsx): targets of the `note` event in HX-Trigger
  sbMessage: 'sb-message',
  sbError: 'sb-error',
  sbMotd: 'sb-motd', // motd event

  // pages
  wait: 'wait', //               hx-indicator of the signup and password reset forms (animations.css)
  timerButton: 'timerbutton', // replaced with <hx-partial> when a fill ends
  fillTank: 'fill-tank', //      tank of the fill form (legend + hidden tankid), swapped by the tank picker
  thumbs: 'thumbs', //           photo thumbnails in the log entry form, target of the upload
  tableTotal: 'table-total', //  "Total: n" under the fills / stats tables

  // theme and background dialog (pages/settings/user/palette.tsx, local.js, app.css)
  themeHub: 'theme-hub', //      form that receives the `setdata` event
  themeAuto: 'theme-auto',
  blurKeeper: 'blur-keeper',
  alphaKeeper: 'alpha-keeper',
  bgPlain: 'css-bg-plain',
  bgDefault: 'css-bg-default',
  bgUrl: 'css-bg-url',
  bgUrlKeeper: 'bgurl-keeper',
} as const

export type DomId = (typeof ID)[keyof typeof ID]

// css selector of an id: sel(ID.main) is '#main'

export const sel = (id: DomId) => `#${id}`
