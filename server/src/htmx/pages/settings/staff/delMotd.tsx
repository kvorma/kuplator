import { DBFIRST } from '@/db/ids'
import { toInt } from '@/db/validation'
import { ButtonsRow, CancelButton, ModalBody } from '@/dialogs/modal'
import { apiPost } from '@/htmx/ctrl/urls'
import { FieldSet } from '@/htmx/lib/inputs'
import { hxErr, hxOk, hxRemoved } from '@/htmx/lib/result'
import type { HxResult, PostProps } from '@/htmx/types'
import { e, fmtDate } from '@/lib/utils'
import { motds } from '@/main'

export async function motdListModal(): Promise<HxResult> {
  return hxOk(
    <ModalBody>
      <FieldSet flat label="Click to cancel message" class="medium-height scroll">
        <table class="stripes">
          <thead class="fixed surface">
            <tr>
              <th>Audience</th>
              <th>Active</th>
              <th>Expires</th>
              <th>message</th>
            </tr>
          </thead>
          <tbody>
            {motds.all.map(
              (m) =>
                m.id >= DBFIRST && (
                  <tr
                    hx-post={apiPost('staff', 'delmotd', m.id)}
                    hx-confirm={`Delete message '${m.message.slice(0, 20)}..'? Please confirm.`}
                    hx-swap="delete"
                  >
                    <td>{e`${m.audience}`}</td>
                    <td>{fmtDate(m.validFrom, 'yy-MM-DD')}</td>
                    <td>{fmtDate(m.validUntil, 'yy-MM-DD')}</td>
                    <td>{e`${m.message.slice(0, 40)}`}</td>
                  </tr>
                )
            )}
          </tbody>
        </table>
      </FieldSet>
      <ButtonsRow>
        <CancelButton label="Close" />
      </ButtonsRow>
    </ModalBody>
  )
}

export async function cancelMotd({ params, ses }: PostProps): Promise<HxResult> {
  const id = toInt(params.get('id'))
  if (!id) return hxErr('id')
  const res = await motds.del(id, ses.user.id)
  return res.ok ? hxRemoved('message deleted') : hxErr('db', res.error)
}
