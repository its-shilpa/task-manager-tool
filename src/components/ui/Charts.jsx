import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate, percent } from '../../utils/format'
import { STATUS_META, STATUS_ORDER } from '../../utils/status'
import Icon from './Icon'

// The workflow at a glance: one step per status, each a link to its tasks,
// and one bar that shows how the work is spread over the steps.
const BAR_ORDER = ['completed', 'active', 'accepted', 'new', 'failed']

export function StatusFlow({ counts, link }) {
  return (
    <div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STATUS_ORDER.map((status, index) => (
          <li key={status} className="relative">
            <Link
              to={`${link}status=${status}`}
              className="block rounded-lg border border-line bg-surface-2 px-4 py-3 transition hover:border-accent"
            >
              <span className="flex items-center gap-2 text-sm text-muted">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_META[status].color }} />
                {STATUS_META[status].label}
              </span>
              <span className="mt-1 block text-3xl font-extrabold">{counts[status]}</span>
            </Link>
            {/* Arrow to the next step. "Failed" is a side exit, so no arrow leads to it. */}
            {index < 3 && (
              <span className="absolute top-1/2 -right-3 z-10 hidden h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-accent sm:flex">
                <Icon name="arrowRight" className="h-3 w-3" />
              </span>
            )}
          </li>
        ))}
      </ol>

      {counts.total > 0 && (
        <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          {BAR_ORDER.filter((status) => counts[status] > 0).map((status) => (
            <span
              key={status}
              title={`${STATUS_META[status].label}: ${counts[status]} (${percent(counts[status], counts.total)}%)`}
              style={{ flexGrow: counts[status], flexBasis: 0, background: STATUS_META[status].color }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// Columns: completed tasks per day. Hover or tab to a day to read its number.
export function TrendChart({ days, scope }) {
  const [active, setActive] = useState(null)
  const max = Math.max(...days.map((day) => day.count), 1)
  const total = days.reduce((sum, day) => sum + day.count, 0)
  const shown = active === null ? null : days[active]

  return (
    <figure>
      <figcaption className="mb-4 flex items-baseline justify-between gap-4">
        <span>
          <span className="block font-display text-lg font-bold">Completed per day</span>
          <span className="text-sm text-muted">Last 14 days, {scope}</span>
        </span>
        <span className="text-sm text-muted" aria-live="polite">
          {shown ? <><b className="text-fg">{shown.count}</b> on {formatDate(shown.day)}</> : <><b className="text-fg">{total}</b> in total</>}
        </span>
      </figcaption>

      <div className="flex gap-3">
        <div className="flex h-36 flex-col justify-between text-right text-xs text-muted tabular-nums" aria-hidden="true">
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="flex h-36 flex-1 border-t border-b border-line" onPointerLeave={() => setActive(null)}>
          {days.map((day, index) => (
            <button
              key={day.day}
              type="button"
              aria-label={`${formatDate(day.day)}: ${day.count} completed`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="flex flex-1 items-end justify-center px-px"
            >
              <span
                className={`w-full max-w-6 rounded-t bg-accent transition-opacity ${active === null || active === index ? '' : 'opacity-40'}`}
                style={{ height: `${(day.count / max) * 100}%` }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-6 text-xs text-muted" aria-hidden="true">
        <span>{formatDate(days[0].day)}</span>
        <span>Today</span>
      </div>
    </figure>
  )
}
