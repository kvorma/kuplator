import { ButtonsRow, CancelButton, ModalBody } from '@/dialogs/modal'
import { apiPost } from '@/htmx/ctrl/urls'
import { hxErr, hxRemoved } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import type { PostActs } from '@/htmx/ctrl/ops'
import { e, fmtDate } from '@/lib/utils'
import { auth, logger } from '@/main'
import type { Session } from '@/srvs/session'
import { FieldSet } from '@/htmx/lib/inputs'

export function SessionsTable({ ses }: { ses: Session }) {
  const sessions = auth.getSessionsById(ses.user.id)
  return (
    <ModalBody>
      <h6>Sessions: {e`${ses.user.name}`}</h6>
      click to delete
      <div class="fit-w">
        <FieldSet flat class="medium-height scroll">
          <table class="stripes">
            <thead>
              <tr>
                <th>token</th>
                <th>device</th>
                <th>expires</th>
                <th>last seen</th>
                <th>user-agent</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((t) => (
                <tr
                  hx-post={apiPost('user', 'sessions', 'delete', t.token)}
                  hx-confirm={`Delete session ${t.token.slice(24)}? Please confirm.`}
                  hx-swap="delete"
                >
                  {ses.token === t.token ? (
                    <td>
                      <mark>{t.token.slice(24)}</mark>
                    </td>
                  ) : (
                    <td>{t.token.slice(24)}</td>
                  )}
                  <td>{t.dev.class}</td>
                  <td>{fmtDate(t.expiresAt)}</td>
                  <td>{fmtDate(t.seenAt)}</td>
                  <td>{e`${t.dev.userAgent.browser} ${t.dev.userAgent.version} (${t.dev.userAgent.os})`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </FieldSet>
      </div>
      <ButtonsRow>
        <CancelButton label="close" />
      </ButtonsRow>
    </ModalBody>
  )
}

// POST /htmx/auth/user?op=sessions&act=<action>

export const sessionsActs = {
  delete: deleteSession, // click on a session row: ?id=<token>
} satisfies PostActs

// user's own sessions only

async function deleteSession({ params, ses }: PostProps) {
  const token = params.get('id')
  if (!token || !auth.getSessionsById(ses.user.id).some((s) => s.token === token)) return hxErr('id')

  logger.debug('deleting session', token)
  const res = await auth.deleteSession(token)
  return res.ok ? hxRemoved('session deleted') : hxErr('db', res.error)
}
