import type { LogbookView } from '@/db/types'
import { apiGet } from '@/htmx/ctrl/urls'
import { HCard, List, Row } from '@/htmx/lib/cards'
import { e, fmtDate } from '@/lib/utils'
import { auth, views } from '@/main'
import type { Session } from '@/srvs/session'

export function Issues({ ses }: { ses: Session }) {
  const logs = views.logbook.list.filter((i) => i.issues !== null)

  return (
    <List>
      {logs.map((log) => (
        <IssueEntry log={log} canEdit={auth.hasPermission(ses.user, log.skipperId, 'staff')} />
      ))}
    </List>
  )
}

interface LogProps {
  log: LogbookView
  canEdit: boolean
}

export function IssueEntry({ log, canEdit }: LogProps) {
  const tip = canEdit ? 'mark as open or fixed' : 'Issue status'
  return (
    <HCard tag1={log.shipId} tag2={log.fixedBy ? 'Fixed' : 'Open'}>
      <Row icon="boat" tip="Boat, Date and skipper">
        <b>{e`${log.ship}`}</b>
        <span>{fmtDate(log.date, 'YYYY-MM-DD')}</span>
        <span>{e`${log.skipper}`}</span>
      </Row>
      <Row multi icon="notice" iclass={log.fixedAt ? '' : 'error-text'}>
        {e`${log.issues}`}
      </Row>
      <Row icon="tool" tip={tip} popup={canEdit ? apiGet('logs', 'fix', log.id) : undefined}>
        {log.fixedAt ? (
          <>
            <b>Fixed: {fmtDate(log.fixedAt, 'YYYY-MM-DD')}</b>
            By: {e`${log.fixedBy}`}
          </>
        ) : (
          <b>Fixed: no</b>
        )}
      </Row>
      {log.fixNote && (
        <Row multi icon="work">
          {e`${log.fixNote}`}
        </Row>
      )}
    </HCard>
  )
}
