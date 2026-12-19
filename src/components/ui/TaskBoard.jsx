import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import useAction from '../../hooks/useAction'
import useApi from '../../hooks/useApi'
import { post } from '../../lib/api'
import { formatDate } from '../../utils/format'
import { STATUS_META, STATUS_ORDER } from '../../utils/status'
import Avatar from './Avatar'
import Icon from './Icon'
import { PriorityBadge } from './TaskList'

// The button on your own cards, for the next step of the workflow
const NEXT = {
  new: { status: 'accepted', label: 'Accept' },
  accepted: { status: 'active', label: 'Start' },
  active: { status: 'completed', label: 'Done' },
}

// One column per status. On small screens the board scrolls sideways.
export default function TaskBoard({ query, onShowAll }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      <div className="grid min-w-[60rem] grid-cols-5 items-start gap-3">
        {STATUS_ORDER.map((status) => (
          <Column key={status} status={status} query={query} onShowAll={() => onShowAll(status)} />
        ))}
      </div>
    </div>
  )
}

function Column({ status, query, onShowAll }) {
  const { data, error, reload } = useApi(`/tasks?${query}&status=${status}`, ['task'])
  const meta = STATUS_META[status]

  return (
    <section aria-label={meta.label} className="rounded-xl border border-line bg-surface/60 p-2">
      <h2 className="flex items-center gap-2 border-t-2 px-2 pt-2.5 pb-3 text-sm font-bold" style={{ borderColor: meta.color }}>
        {meta.label}
        <span className="ml-auto rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">{data?.counts[status] ?? ''}</span>
      </h2>
      {error && <button type="button" onClick={reload} className="btn-ghost w-full">Try again</button>}
      <ul className="space-y-2">
        {data?.tasks.map((task) => <Card key={task.id} task={task} onChange={reload} />)}
      </ul>
      {data?.tasks.length === 0 && (
        <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-muted">Empty</p>
      )}
      {data?.hasMore && <button type="button" onClick={onShowAll} className="btn-ghost mt-2 w-full">Show all</button>}
    </section>
  )
}

function Card({ task, onChange }) {
  const { currentUser } = useAuth()
  const [busy, run] = useAction()
  const next = task.assigneeId === currentUser.id ? NEXT[task.status] : null

  const advance = async () => {
    await run(() => post(`/tasks/${task.id}/status`, { status: next.status }), `Moved to ${STATUS_META[next.status].label}`)
    onChange()
  }

  return (
    <li className="card p-3 transition hover:border-accent">
      <Link to={`/tasks/${task.id}`} className="block">
        <span className="block text-sm font-bold break-words">{task.title}</span>
        {task.teamName && <span className="mt-0.5 block truncate text-xs text-muted">{task.teamName}</span>}
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className={`flex items-center gap-1 ${task.overdue ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}`}>
          <Icon name="calendar" className="h-3.5 w-3.5" />
          {formatDate(task.dueDate)}
          {task.overdue && ' (overdue)'}
        </span>
        <PriorityBadge priority={task.priority} />
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
        <Avatar name={task.assigneeName || '?'} className="h-6 w-6 text-[10px]" />
        <span className="min-w-0 flex-1 truncate text-xs">{task.assigneeName || 'Unassigned'}</span>
        {next && (
          <button type="button" disabled={busy} onClick={advance} className="btn-primary px-2.5 py-1 text-xs" aria-label={`${next.label}: ${task.title}`}>
            {next.label}
          </button>
        )}
      </div>
    </li>
  )
}
