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
            <Link to={`${link}status=${status}`} className="tile block px-4 py-4 transition hover:brightness-[0.97] dark:hover:brightness-125">
              <span className="eyebrow flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_META[status].color }} />
                {STATUS_META[status].label}
              </span>
              <span className="figure mt-3 block text-5xl">{counts[status]}</span>
            </Link>
            {/* Arrow to the next step. "Failed" is a side exit, so no arrow leads to it. */}
            {index < 3 && (
              <span className="absolute top-1/2 -right-3 z-10 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-accent sm:flex">
                <Icon name="arrowRight" className="h-3 w-3" />
              </span>
            )}
          </li>
        ))}
      </ol>

      {counts.total > 0 && (
        <div className="mt-4 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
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

// Ring: share of tasks completed, with the two shares written under it.
export function CompletionRing({ completed, total }) {
  const done = percent(completed, total)
  const radius = 42
  const length = 2 * Math.PI * radius
  const arc = total === 0 ? 0 : (completed / total) * length

  return (
    <figure>
      <div className="relative mx-auto aspect-square w-full max-w-52">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={`${done}% of ${total} tasks completed`}>
          <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="11" style={{ stroke: 'var(--chart-rest)' }} />
          {arc > 0 && (
            <circle
              cx="50" cy="50" r={radius} fill="none" strokeWidth="11" strokeLinecap={arc < length ? 'round' : 'butt'}
              strokeDasharray={`${arc} ${length}`}
              style={{ stroke: 'var(--s-completed)', transition: 'stroke-dasharray 0.8s ease' }}
            >
              <title>{`Completed: ${completed} of ${total}`}</title>
            </circle>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="figure text-5xl">{done}%</span>
          <span className="eyebrow mt-1">Done</span>
        </div>
      </div>
      <figcaption className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
        <span>
          <span className="eyebrow flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: 'var(--s-completed)' }} />Completed</span>
          <span className="figure mt-2 block text-4xl">{completed}</span>
        </span>
        <span>
          <span className="eyebrow flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: 'var(--chart-rest)' }} />Not done</span>
          <span className="figure mt-2 block text-4xl">{total - completed}</span>
        </span>
      </figcaption>
    </figure>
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
      <figcaption className="mb-5 flex items-end justify-between gap-4">
        <span>
          <span className="eyebrow block">Last 14 days, {scope}</span>
          <span className="page-title mt-1 block text-3xl">Completed per day</span>
        </span>
        <span className="text-right" aria-live="polite">
          <span className="figure block text-4xl">{shown ? shown.count : total}</span>
          <span className="eyebrow">{shown ? formatDate(shown.day) : 'In total'}</span>
        </span>
      </figcaption>

      <div className="flex gap-3">
        <div className="flex h-40 flex-col justify-between text-right text-xs text-muted tabular-nums" aria-hidden="true">
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="flex h-40 flex-1 border-b border-line bg-[linear-gradient(var(--line)_1px,transparent_1px)] bg-[length:100%_50%]" onPointerLeave={() => setActive(null)}>
          {days.map((day, index) => (
            <button
              key={day.day}
              type="button"
              aria-label={`${formatDate(day.day)}: ${day.count} completed`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="flex flex-1 items-end justify-center px-0.5"
            >
              <span
                className={`w-full max-w-7 rounded-t-[4px] transition-opacity ${active === null || active === index ? '' : 'opacity-40'}`}
                style={{ height: `${(day.count / max) * 100}%`, background: 'var(--chart)' }}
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
