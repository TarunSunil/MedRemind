import { memo, useMemo, useState } from 'react'
import { useStoreSelector, selectLogs } from '../store'
import type { DoseLog } from '../types'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Clock } from '@phosphor-icons/react/dist/csr/Clock'
import { MinusCircle } from '@phosphor-icons/react/dist/csr/MinusCircle'
import { XCircle } from '@phosphor-icons/react/dist/csr/XCircle'
function dateLabel(timestamp: number) {
  const date = new Date(timestamp)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const sameDay = (left: Date, right: Date) =>
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  if (sameDay(date, today)) return 'Today'
  if (sameDay(date, yesterday)) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

function statusLabel(status: DoseLog['status']) {
  return {
    TAKEN: 'Taken',
    SKIPPED: 'Skipped',
    SNOOZED: 'Snoozed',
    MISSED: 'Missed',
  }[status]
}

function StatusIcon({ status }: { status: DoseLog['status'] }) {
  const Icon = { TAKEN: CheckCircle, SKIPPED: XCircle, SNOOZED: Clock, MISSED: MinusCircle }[status]
  return <Icon aria-hidden="true" size={19} weight="light" />
}


const HistoryLogRow = memo(function HistoryLogRow({ log }: { log: DoseLog }) {
  return (
    <li className="history-row">
      <div className="history-medication">
        <strong>{log.medName}</strong>
        <span>{new Date(log.scheduledAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      <span className={`dose-status status-${log.status.toLowerCase()}`}><StatusIcon status={log.status} />{statusLabel(log.status)}</span>
    </li>
  )
})

export default function HistoryPage() {
  const logs = useStoreSelector(selectLogs)
  const [visibleCount, setVisibleCount] = useState(100)
  const groups = useMemo(() => {
    const result = new Map<string, DoseLog[]>()
    logs.slice(0, visibleCount).forEach((log) => {
      const key = new Date(log.scheduledAt).toDateString()
      result.set(key, [...(result.get(key) ?? []), log])
})
    return [...result.entries()]
  }, [logs, visibleCount])

  return (
    <section className="history-page" aria-labelledby="history-heading">
      <div className="page-title-row">
        <div>
          <h2 id="history-heading">Dose history</h2>
          <p>Recent reminders and how they were handled.</p>
        </div>
      </div>
      {groups.length === 0 ? (
        <div className="empty-state">
          <p>Your history will appear here.</p>
          <span>When a reminder rings, choose Taken, Snooze, or Skip.</span>
        </div>
      ) : (
        <div className="history-groups">
          {groups.map(([key, dayLogs]) => (
            <section
              className="history-group card"
              key={key}
              aria-label={dateLabel(dayLogs[0].scheduledAt)}
            >
              <h3>{dateLabel(dayLogs[0].scheduledAt)}</h3>
              <ul>
                {dayLogs.map((log) => (
                  <HistoryLogRow key={log.id} log={log} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {logs.length > visibleCount && <button type="button" className="ghost show-earlier" onClick={() => setVisibleCount((count) => count + 100)}>Show earlier</button>}
    </section>
  )
}

