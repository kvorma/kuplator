import type { MotdInDb } from '@/db/types'
import { toString } from '@/db/validation'
import { ModalForm } from '@/dialogs/modal'
import { apiPost } from '@/htmx/ctrl/urls'
import { hxErr, hxFieldErr, hxMsg, hxOk } from '@/htmx/lib/result'
import { DateTime, FieldSet, TextArea, Toggle } from '@/htmx/lib/inputs'
import type { HxResult, PostProps } from '@/htmx/types'
import { parseDateTime } from '@/lib/utils'
import { motds } from '@/main'

export async function motdModal(): Promise<HxResult> {
  return hxOk(
    <ModalForm post={apiPost('staff', 'newmotd')}>
      <FieldSet flat label="Send message to users">
        <Toggle
          label="Staff / All"
          on="background_dot_small"
          off="background_dot_large"
          checked={true}
          name="audience"
          value="all"
        />
        <nav class="row">
          <DateTime name="from" label="Visible from" value={new Date()} />
        </nav>
        <nav class="row">
          <DateTime name="until" label="Expires at" value={new Date(Date.now() + 7 * 86400_000)} />
        </nav>
        <TextArea required name="message" label="Message" value="" />
      </FieldSet>
    </ModalForm>
  )
}

// The browser enforces `required` and the date formats, these checks are for what gets past it.
// An expiry before the start would store a message that never shows.

export async function saveMotd({ form, ses }: PostProps): Promise<HxResult> {
  const message = toString(form.get('message'), 'long')
  if (!message) return hxFieldErr('message', 'form')
  const validFrom = parseDateTime(form.get('fromDate'), form.get('fromTime'))
  if (!validFrom) return hxFieldErr('fromDate', 'form')
  const validUntil = parseDateTime(form.get('untilDate'), form.get('untilTime'))
  if (!validUntil || validUntil <= validFrom) return hxFieldErr('untilDate', 'form')

  const newMotd: MotdInDb = {
    audience: form.get('audience') === 'all' ? 'kuplero' : 'staff',
    createdBy: ses.user.id,
    message,
    validFrom,
    validUntil,
  }
  const res = await motds.new(newMotd)
  if (res.ok) {
    return hxMsg('New message stored')
  } else {
    return hxErr('db', res.error)
  }
}
