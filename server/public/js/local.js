// some javascript routines to keep hx-on cleaner

// returns user preferred color-scheme

function preferredMode() {
  if (window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

// Listens color-scheme changes, updates ui and server state
// themeAuto: selector of the "System" radio button of the theme dialog, set by onPageLoad()
// themeUrl: where the change is reported, set by onPageLoad() (empty on the public pages: nothing to report)

let themeAuto = ''
let themeUrl = ''
function updateColorScheme() {
  const el = themeAuto ? document.querySelector(themeAuto) : null
  if (el && !el.checked) return
  if (event === undefined) return
  if (event.matches) {
    ui('mode', 'dark')
    if (themeUrl) void htmx.ajax('POST', themeUrl, { values: { theme: 'dark' } })
  } else {
    ui('mode', 'light')
    if (themeUrl) void htmx.ajax('POST', themeUrl, { values: { theme: 'light' } })
  }
}

// sets up initial theme and installs listener for changes
let pageInitialized = false
function onPageLoad(theme, themeAutoSelector, themeReportUrl) {
  if (pageInitialized) {
    console.log('Theme listener already active - skipping')
    return
  }
  pageInitialized = true
  themeAuto = themeAutoSelector
  themeUrl = themeReportUrl
  ui('mode', theme)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateColorScheme)
  dialogHistory()
}

// Back closes the open dialog. On iOS a back swipe is a history step, not a close request, and it
// would leave the page (to the login screen). So while any dialog is open there is one extra
// history entry: going back pops it and closes the dialogs. A dialog closed some other way (a
// button, Esc, a close request on Android) pops the entry itself with history.back().
// Leaving the entry would also make htmx restore the page below (its state is {htmx: true} after
// a tab switch), which is cancelled: the page has not changed.
// Our entry carries htmx: true as well: htmx sets {htmx: true} on any entry without it after a request,
// which would drop the dialog mark when the content of a dialog arrives after the push (and a later
// Forward into the entry would not be recognized, e2e/dialogs.spec.ts). The restore htmx would start for
// that Forward is cancelled like the others.

function dialogHistory() {
  let pushed = false // our entry is the current one
  let ownBack = false // the next popstate comes from our history.back()
  let skipRestore = false
  let timer = 0

  const openDialogs = () => [...document.querySelectorAll('dialog[open], dialog:popover-open')]

  // after any open/close: add or remove the entry. Debounced, so a switch from one dialog to
  // another (the sidemenu closes when a modal opens) keeps it.
  const sync = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const open = openDialogs().length > 0
      if (open && !pushed) {
        history.pushState({ htmx: true, dialog: true }, '')
        pushed = true
      } else if (!open && pushed) {
        pushed = false
        ownBack = true
        history.back()
      }
    }, 50)
  }

  window.addEventListener('popstate', () => {
    skipRestore = true
    setTimeout(() => (skipRestore = false), 200) // htmx checks after 1 ms
    if (ownBack) {
      ownBack = false
      return
    }
    if (pushed) {
      // back with dialogs open: close them
      pushed = false
      for (const d of openDialogs()) {
        if (d.matches(':popover-open')) d.hidePopover()
        else closeDialog(`#${d.id}`)
      }
    } else if (history.state?.dialog) {
      // forward into an entry of a closed dialog: step back over it
      ownBack = true
      history.back()
    } else {
      skipRestore = false // a normal history step: htmx restores the page
    }
  })

  document.addEventListener('htmx:before:history:restore', (e) => {
    if (skipRestore) e.preventDefault()
  })

  // dialogs: the open attribute. Popovers (the sidemenu): the toggle event, which does not bubble
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true })
  document.addEventListener('toggle', (e) => e.target instanceof HTMLDialogElement && sync(), true)
}

// Sets the background settings from a `setdata` event: the theme dialog's inputs and the css variables of the
// page. The server sends the settings of the session's color scheme (light and dark have their own) after a
// theme change, so the page follows the new scheme. Setting the inputs sends nothing back (no change event).
//   updates: { mode, url, blur, alpha }, any of them (BackgroundInDb)
//   inputs: their selectors, see paletteInputs in pages/settings/user/palette.tsx

function updatePalette(updates, inputs) {
  if (!updates) return
  const root = document.documentElement.style
  // a slider: an input event redraws its track (beer.js) and its number (hx-live); it posts only on change
  const slide = (sel, value) => {
    const input = htmx.find(sel)
    if (!input) return
    input.value = String(value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  if (updates.mode && inputs.mode[updates.mode]) {
    const radio = htmx.find(inputs.mode[updates.mode])
    if (radio) radio.checked = true // the background follows in css (body:has(#css-bg-…:checked))
  }
  if (updates.url !== undefined) {
    const url = htmx.find(inputs.url)
    if (url) url.value = updates.url ?? ''
    root.setProperty('--bg-url', `url(${updates.url ?? ''})`)
  }
  if (updates.blur !== undefined) {
    slide(inputs.blur, updates.blur)
    root.setProperty('--blurvalue', `${updates.blur}px`)
    for (const g of document.querySelectorAll('.glass')) g.classList.toggle('frosted', Number(updates.blur) > 0)
  }
  if (updates.alpha !== undefined) {
    slide(inputs.alpha, updates.alpha)
    root.setProperty('--refraction', `0.${updates.alpha}`)
  }
}

// number of elements matching sel that the selects leave shown (the same match as filterCss), without asking
// the browser for layout. For one hx-live expression per page (liveCount in src/htmx/lib/cards.tsx): the
// fill count of FillButton. The "Total: n" under the tables is a css counter instead (table.hrows, app.css).

function countShown(sel, v1, v2) {
  return document.querySelectorAll(sel + filterMatch(v1, v2)).length
}

// css rule that filters cards (.hcard) and table rows (.hrow) by the selects in the header.
// Called by the hx-live expression of LiveFilter (src/htmx/lib/cards.tsx), which has the same
// function for the first render: keep the two the same.
//   v1: value of #select1, '0' = no filter        v2: value of #select2, 'All' or '0' = no filter

function filterCss(v1, v2) {
  const t1 = filterTag(1, v1)
  const t2 = filterTag(2, v2)
  let css = ''
  if (t1) css += `:is(.hcard, .hrow)[data-tag1]:not(${t1}) { display: none } `
  if (t2) css += `:is(.hcard, .hrow)[data-tag2]:not(${t2}) { display: none } `
  // NoCard shows when its list has no card left (a table has its "Total: 0" instead)
  return css + `.list:not(:has(> .hcard${filterMatch(v1, v2)})) > .nocard { display: flex }`
}

// [data-tag<n>="v"], or '' when v is no filter ('0', or 'All' for select2)
function filterTag(n, v) {
  return v === undefined || String(v) === '0' || (n === 2 && v === 'All') ? '' : `[data-tag${n}="${v}"]`
}

// selector suffix for the cards / rows that filterCss leaves shown: without the tag, or with the selected one
function filterMatch(v1, v2) {
  const t1 = filterTag(1, v1)
  const t2 = filterTag(2, v2)
  return (t1 && `:is(:not([data-tag1]), ${t1})`) + (t2 && `:is(:not([data-tag2]), ${t2})`)
}

// Dialogs are native: showModal() opens, close() (or a close request: Esc, back on Android, command="close" /
// "request-close" buttons, closedby) closes. BeerCSS only styles them (dialog[open]); its ui() is not used for
// dialogs. An opener has data-dialog="#id" (and hx-get for the content); in code, openDialog().
//   selector: the dialog ('#modal' etc.)   path, target: GET the content from path into target (outerHTML)

function openDialog(selector, path, target) {
  const d = document.querySelector(selector)
  if (d && !d.open) d.showModal()
  if (path) void htmx.ajax('GET', path, { target, swap: 'outerHTML' })
}

// Closing a closed dialog does nothing
function closeDialog(selector) {
  document.querySelector(selector)?.close()
}

document.addEventListener('click', (event) => {
  const opener = event.target instanceof Element ? event.target.closest('[data-dialog]') : null
  if (opener) openDialog(opener.dataset.dialog)
})

// A header select whose last item opens the add dialog (SelectStr `launch`: on mobile the menu item
// replaces the Add button). Called on change: picking any other item only remembers it. Picking `item`
// opens the dialog `modal`, its content from GET `path` into `form`, and puts the previous choice back
// (no filter or state change). That happens after the change event: the select's hx-post skips `item`
// with a trigger filter, which must still see it.

function launchFromOptions(el, item, path, modal, form) {
  if (el.value !== item) {
    el.dataset.prev = el.value
    return
  }
  const prev = el.dataset.prev ?? [...el.options].find((o) => o.defaultSelected)?.value ?? el.options[0].value
  setTimeout(() => (el.value = prev))
  openDialog(modal, path, form)
}

// snackbar helper, opens popover, delays + close, then by sub: 'reload' reloads the page, 'logout' logs out.
// A dialog that still shows its placeholder (data-placeholder, dialogs/modal.tsx and popup.tsx) is closed
// first: the GET of its content failed with this message.

const snackDelays = {
  error: '5s',
  logout: '3s',
  reload: '2s',
  note: '3s',
  motd: '20s',
}

// message of the day (html/snackbar.tsx): msgs are plain texts, one paragraph each (textContent, nothing to escape)

async function showMotd(el, textSel, msgs) {
  el.querySelector(textSel).replaceChildren(
    ...msgs.map((m) => {
      const p = document.createElement('p')
      p.textContent = m
      return p
    })
  )
  el.showPopover()
  await htmx.timeout(snackDelays.motd)
  el.hidePopover()
}

async function handleSnackbar(type, sub, id, modal, logoutUrl) {
  for (const d of document.querySelectorAll('dialog[open]')) {
    if (d.querySelector('[data-placeholder]')) closeDialog(`#${d.id}`)
  }

  const delay = snackDelays[sub] ?? '3s'
  const el = htmx.find(id)
  if (el && el.showPopover !== undefined) {
    el.showPopover()
    if (!delay) return
    await htmx.timeout(delay)
    el.hidePopover()
    if (sub === 'reload') {
      location.reload()
    } else if (sub === 'logout') {
      closeDialog(modal)
      await htmx.ajax('POST', logoutUrl)
    }
  } else {
    console.log('handleSnackBar: could not find element ', id)
  }
}

// Every request carries the server run id the page was rendered with (<body data-run>, html/page.tsx).
// The server reloads a page from an earlier server process (isStalePage in main.ts).

document.addEventListener('htmx:config:request', (event) => {
  const run = document.body.dataset.run
  if (run) event.detail.ctx.request.headers['X-Run-Id'] = run
})

// Server-side validation error for one form field (hxFieldErr() on the server).
// htmx dispatches the event on the element that sent the request; the field is the one named
// `field` in its form (the first one of that name, for a radio group). The error is cleared on the next edit:
// an input with a custom validity blocks form submit.
// Without such a field the error goes to the error snackbar (`sb`, its selector), so it is never lost.

document.addEventListener('fielderror', (event) => {
  const { field = '', msg = '', code, sb } = event.detail ?? {}
  const form = event.target instanceof Element ? event.target.closest('form') : null
  const el = form?.querySelector(`[name="${CSS.escape(field)}"]`)
  if (!el || typeof el.setCustomValidity !== 'function') {
    console.log('fielderror: no such form field ', field)
    if (sb) htmx.trigger(sb, 'note', { sub: 'error', msg, code })
    return
  }
  el.setCustomValidity(msg)
  el.reportValidity()
  // any edit of the field clears it: the form listens, as a radio group marks only its first radio but another
  // radio of the group gets the input event
  const clear = (e) => {
    if (e.target.name !== field) return
    el.setCustomValidity('')
    form.removeEventListener('input', clear)
  }
  form.addEventListener('input', clear)
})

// based on: https://github.com/benkaiser/fileinput-image-resize/blob/master/src/index.ts
// resize image before uploading to server. Size and quality taken from data-attributes.
// Tries first webp and then fails back to jpeg (iOS). 1600x1600Q80 webp is about 100KB.
// When done, htmx.triggers the calling element to proceed with upload.

// const loadImage = (url: string): Promise<HTMLImageElement> => {
const loadImage = (url) => {
  return new Promise((fulfill, _reject) => {
    let imageObj = new Image()

    imageObj.onload = () => fulfill(imageObj)
    imageObj.src = url
  })
}

// function onChangeImage(input: HTMLInputElement, event: Event) {
async function resizeImage(input, event) {
  const maxWidth = input.dataset.maxWidth ? parseInt(input.dataset.maxWidth) : 500
  const maxHeight = input.dataset.maxHeight ? parseInt(input.dataset.maxHeight) : 500
  const quality = input.dataset.quality ? parseInt(input.dataset.quality) : 90
  const format = input.dataset.format ? input.dataset.format : 'webp'

  const htmxId = event.target.id
  const reader = new FileReader()
  reader.onload = (event) => {
    Promise.all([loadImage(event.target.result)]).then((images) => {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')

      const originalWidth = images[0].width
      const originalHeight = images[0].height
      // fit the image in the maxWidth and maxHeight
      let imageWidth = originalWidth
      let imageHeight = originalHeight
      if (originalWidth > maxWidth) {
        imageWidth = maxWidth
        imageHeight = (originalHeight * maxWidth) / originalWidth
      }
      if (imageHeight > maxHeight) {
        imageHeight = maxHeight
        imageWidth = (originalWidth * maxHeight) / originalHeight
      }
      canvas.width = imageWidth
      canvas.height = imageHeight
      context.drawImage(images[0], 0, 0, imageWidth, imageHeight)

      // convert the canvas to a blob
      function processBlob(blob) {
        // create a new file from the blob
        const file = new File([blob], 'image.' + blob.type?.replace('image/', '') || 'jpg', {
          type: blob.type,
          lastModified: Date.now(),
        })
        // replace the file in the input
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(file)
        input.files = dataTransfer.files
        // console.log('prepared image:', dataTransfer.files)
        htmx.trigger(`#${htmxId}`, 'resizedone', {}, false)
      }

      canvas.toBlob(
        (blob) => {
          // console.log('creating webp file')
          if (!blob) {
            throw new Error('Failed to create blob for image')
          }
          // fallback to jpeg if we requested webp and got a png
          if (blob.type === 'image/png' && format === 'webp') {
            // console.log('webp not available - creating jpeg file')
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  throw new Error('Failed to create blob for image')
                }
                processBlob(blob)
              },
              'image/jpeg',
              quality / 100
            )
          } else {
            processBlob(blob)
          }
        },
        `image/${format}`,
        quality / 100
      )
    })
  }

  reader.readAsDataURL(input.files[0])
}
