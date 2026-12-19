import { Link } from 'react-router-dom'
import { formatDate } from '../../utils/format'
import { PRIORITIES } from '../../utils/status'
import Icon from './Icon'
import StatusBadge from './StatusBadge'

// Rows of tasks. Used by the dashboards, the task page and the team page.
export default function TaskList({ tasks }) {
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {tasks.map((task) => (
        <li key={task.id}>
          <Link
            to={`/tasks/${task.id}`}
            className="flex flex-col gap-2 px-4 py-3.5 transition hover:bg-surface-2 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">{task.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <span>{task.assigneeName || 'Unassigned'}</span>
                {task.teamName && <span>{task.teamName}</span>}
                <span className={`flex items-center gap-1.5 ${task.overdue ? 'font-semibold text-rose-600 dark:text-rose-300' : ''}`}>
                  <Icon name="calendar" className="h-4 w-4" />
                  {formatDate(task.dueDate)}
                  {task.overdue && ' (overdue)'}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={task.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

// Only high and urgent stand out. Marking everything would mark nothing.
export function PriorityBadge({ priority }) {
  if (priority !== 'high' && priority !== 'urgent') return null
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
      priority === 'urgent' ? 'bg-rose-600 text-white' : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
    }`}>
      {PRIORITIES[priority]}
    </span>
  )
}
