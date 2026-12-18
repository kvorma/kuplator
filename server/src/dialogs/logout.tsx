import { ID } from '@/dom'
import { logoutUrl } from '@/htmx/ctrl/urls'

export const Logout = () => (
  <>
    <dialog id={ID.logout} closedby="closerequest" class="modal medium-elevate tiny-margin small-round">
      <fieldset class="small-round">
        <legend>Please Confirm</legend>
        <nav class="right-align">
          <button class="transparent error-text" hx-post={logoutUrl} commandfor={ID.logout} command="close">
            Logout
          </button>
          <button class="transparent link" commandfor={ID.logout} command="close">
            Cancel
          </button>
        </nav>
      </fieldset>
    </dialog>
  </>
)
