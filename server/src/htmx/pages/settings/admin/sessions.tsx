import { apiPost } from '@/htmx/ctrl/urls'
import { hxErr, hxOk, hxRemoved } from '@/htmx/lib/result'
import type { PostProps } from '@/htmx/types'
import type { PostActs } from '@/htmx/ctrl/ops'
import { e, fmtDate } from '@/lib/utils'
import { auth, logger } from '@/main'
import { ActiveSearch, searchResults } from '@/htmx/lib/activeSearch'
import { byName } from '@/lib/names'
import type { Session } from '@/srvs/session'

export function AllSessions({ isMobile }: { isMobile: boolean }) {
  return (
    <ActiveSearch
      isMobile={isMobile}
      placeholder="username"
      post={apiPost('admin', 'sessions', 'search')}
      title="Select session to delete it"
    >
      <tr class="surface">
        <th>email</th>
        <th>expires</th>
        <th>last seen</th>
        <th>user-agent</th>
        <th>token</th>
        <th>device</th>
      </tr>
    </ActiveSearch>
  )
}

export const sessionsActs = {
  search: searchSessions, // typing in the search field
  delete: deleteSession, //  click on a session row: ?id=<token>
} satisfies PostActs

function searchSessions({ form }: PostProps) {
  const term = form.get('search')
  if (typeof term !== 'string') return hxErr('form')

  const found = auth.getSessionsByEmail(term).sort((a, b) => byName(a.user.name, b.user.name))
  return hxOk(
    searchResults(10, found, (t: Session) => (
      <tr
        hx-post={apiPost('admin', 'sessions', 'delete', t.token)}
        hx-confirm={`Delete session ${t.token.slice(24)}? Please confirm.`}
        hx-swap="delete"
      >
        <td>{e`${t.user.email}`}</td>
        <td>{fmtDate(t.expiresAt)}</td>
        <td>{fmtDate(t.seenAt)}</td>
        <td>{e`${t.dev.userAgent.browser} ${t.dev.userAgent.version} (${t.dev.userAgent.os})`}</td>
        <td>{t.token.slice(24)}</td>
        <td>{t.dev.class}</td>
      </tr>
    ))
  )
}

async function deleteSession({ params }: PostProps) {
  const token = params.get('id')
  if (!token) return hxErr('id')

  logger.debug('deleting session', token)
  const res = await auth.deleteSession(token)
  return res.ok ? hxRemoved('session deleted') : hxErr('db', res.error)
}
