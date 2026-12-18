import { ID, sel } from '@/dom'
import { SnackBar } from '@/html/snackbar'
import { HtmlU, Main } from '@/html/page'
import type { PropsWithChildren } from '@kitajs/html'

interface Props {
  role: 'login' | 'newpasswd' | 'newuser' | 'about' | 'error' | 'response'
}

export function PubCard({ role, children }: PropsWithChildren<Props>) {
  return (
    <HtmlU>
      <Main>
        <div class="large-space" />
        <div class="min blur middle-align center-align no-margin no-padding">
          <article
            class="padding medium-width transparent center-align login"
            hx-on={`note from:${sel(ID.sbError)} -> class.add('shake'); await forEvent('transitionend', 500); class.remove('shake');`}
          >
            {children}
            <nav class="row between-align">
              {role !== 'login' && <a href="/login">Login</a>}
              {role !== 'about' && <a href="/about">About</a>}
              {role !== 'newpasswd' && <a href="/reset">Forgot Password?</a>}
              {role !== 'newuser' && <a href="/signup">Sign Up</a>}
            </nav>
          </article>
        </div>
      </Main>
      <div class="absolute bottom right padding">
        <img width={80} height={80} src="/public/icons/kuplero_192.png" alt="Kuplero logo" />
      </div>

      <SnackBar />
    </HtmlU>
  )
}

export function Page410() {
  return (
    <PubCard role="error">
      <fieldset class="small-round">
        <legend class="left-align">
          <b>Kuplator</b>
        </legend>
        <h6>Confirmation link expired</h6>
        <p>Please resubmit the request.</p>
      </fieldset>
    </PubCard>
  )
}
