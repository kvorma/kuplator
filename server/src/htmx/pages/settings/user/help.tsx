import { ID, sel } from '@/dom'
import { CancelButton, ModalForm } from '@/dialogs/modal'
import { Column } from '@/html/page'
import { apiGet } from '@/htmx/ctrl/urls'
import { Card } from '@/htmx/lib/cards'
import { SvgIcon } from '@/htmx/lib/svgicons'
import { FieldSet } from '@/htmx/lib/inputs'

export function HelpDialog() {
  return (
    <ModalForm controls={<CancelButton label="close" />}>
      <Help flat />
    </ModalForm>
  )
}

export function Welcome() {
  return (
    <Column id="1" pad="small">
      <Card pad="medium">
        <Help />
      </Card>
    </Column>
  )
}

// flat: no frame on mobile (in the help dialog; the welcome card has a frame of its own)

export function Help({ flat = false }: { flat?: boolean }) {
  return (
    <FieldSet flat={flat} label="Kuplator v2.0">
      <section class="left-align">
        <h6>Welcome to Kuplator!</h6>
        <p class="row fit-w">
          <img class="medium icon" src="/public/icons/nitrox-tank.svg" alt="scuba tank" />
          <span class="max">
            Start by&nbsp;
            <a
              class="link"
              href={apiGet('tanks', 'new')}
              hx-boost={`target:${sel(ID.modalForm)} swap:outerHTML`}
              hx-push-url="false"
              data-dialog={sel(ID.modal)}
            >
              adding
            </a>
            &nbsp;your tanks to the registry - the button (+&nbsp;tank) on the top right.
          </span>
        </p>
        <p class="row fit-w">
          <span class="max">
            To record a fill press start button on the top left and select tank. The same button stops the timer and
            opens form. Please add compressor hours carefully. You can later edit the record from the fills column/page.
          </span>
          <img class="large icon" src="/public/icons/coltri.webp" alt="air compressor" />
        </p>
        <p class="row fit-w">
          <img class="large icon" src="/public/icons/kuplero_192.png" alt="Kuplero logo" />
          <span class="max">
            If you are on a mobile, settings sidemenu can be opened pressing the yellow kupla-logo on top right (may
            need side scrolling).
          </span>
        </p>
        <p class="row fit-w">
          <span class="max">
            Compressors and boats have their own pages for book keeping and the last page has statistics.
          </span>
          <SvgIcon icon="urmas" class="uber icon" />
        </p>
      </section>
    </FieldSet>
  )
}
