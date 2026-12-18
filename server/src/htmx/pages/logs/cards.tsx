import { type LogbookView, type PhotosView } from '@/db/types'
import { List, HCard, Row } from '@/htmx/lib/cards'
import { fmtDate, f, e } from '@/lib/utils'
import { auth, views } from '@/main'
import { SvgButton } from '@/htmx/lib/svgicons'
import { apiGet } from '@/htmx/ctrl/urls'
import type { Session } from '@/srvs/session'

export function Logbook({ ses }: { ses: Session }) {
  const logs = views.logbook.list
  const photos = Map.groupBy(views.photos.list, (p) => p.logId)

  return (
    <List>
      {logs.map((log) => (
        <LogEntry
          log={log}
          photos={photos.get(log.id) ?? []}
          canEdit={auth.hasPermission(ses.user, log.skipperId, 'admin')}
        />
      ))}
    </List>
  )
}

interface LogProps {
  log: LogbookView
  photos: PhotosView[]
  canEdit: boolean
}

export function LogEntry({ log, photos, canEdit }: LogProps) {
  return (
    <HCard tag1={log.shipId} modal={canEdit ? apiGet('logs', 'edit', log.id) : undefined}>
      <Row icon="boat">
        <b>{e`${log.ship}`}</b>
        <span>{fmtDate(log.date, 'YYYY-MM-DD')}</span>
        <span>{e`${log.skipper}`}</span>
      </Row>
      <Row icon="route">
        <b>{log.engineHours}h</b>
        Route: {e`${log.route}`}
      </Row>
      <Row icon="fuel">
        <span>
          used: <b>{f(log.fuelUsed)}</b>
        </span>
        <span>
          Filled: <b>{f(log.fuelFilled)}</b>
        </span>
      </Row>
      <Row multi icon="notes">
        {e`${log.notes}`}
      </Row>
      {log.issues ? (
        <>
          <div class="tiny-space" />
          <Row multi icon="notice" iclass={log.fixedAt ? '' : 'error-text'}>
            {e`${log.issues}`}
          </Row>
          <Row icon="tool" tip="mark as open or fixed" popup={apiGet('logs', 'fix', log.id)}>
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
        </>
      ) : (
        ''
      )}
      {photos.length > 0 && (
        <nav class="row scroll">
          <SvgButton icon="camera" tip="click photos to enlarge" class="extra" />
          {photos.map((p) => (
            <ThumbA photo={p} />
          ))}
        </nav>
      )}
    </HCard>
  )
}

function ThumbA({ photo }: { photo: PhotosView }) {
  const url = '/photos/' + photo.name.slice(0, 2) + '/' + photo.name
  return (
    <a href={url} target="_blank" class="border square large">
      <img class="responsive" src={photo.thumbnail} alt="thumbnail" />
    </a>
  )
}
