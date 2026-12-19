import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { post, remove } from '../lib/api'
import { formatDate, formatTime } from '../utils/format'
import { PRIORITIES, STATUS_META } from '../utils/status'
import Avatar from '../components/ui/Avatar'
import { Field, FormModal } from '../components/ui/Form'
import Page, { Loaded } from '../components/ui/Page'
import StatusBadge from '../components/ui/StatusBadge'

// One sentence for each line of the history
const describe = ({ kind, body }) =>
  ({
    created: `created the task, ${body}`,
    assigned: `assigned the task to ${body}`,
    edited: `changed ${body}`,
    status: body === 'reopened' ? 'reopened the task' : `set the status to ${STATUS_META[body]?.label.toLowerCase()}`,
  })[kind]

export default function TaskDetail() {
  const { id } = useParams()
  const { currentUser, isAdmin } = useAuth()
  const navigate = useNavigate()
  const detail = useApi(`/tasks/${id}`, ['task'])
  const [failing, setFailing] = useState(false)
  const [comment, setComment] = useState('')
  const [busy, run] = useAction()

  const back = { to: '/tasks', label: 'Tasks' }
  if (!detail.data) return <Page title="Task" back={back}><Loaded from={detail}>{() => null}</Loaded></Page>

  const { task, activity } = detail.data
  const mine = task.assigneeId === currentUser.id
  const finished = task.status === 'completed' || task.status === 'failed'

  const setStatus = async (status, message, note) => {
    await run(() => post(`/tasks/${id}/status`, { status, note }), message)
    setFailing(false)
    detail.reload() // also after an error: somebody else may have changed the task
  }

  const sendComment = async (event) => {
    event.preventDefault()
    if (await run(() => post(`/tasks/${id}/comments`, { body: comment }))) {
      setComment('')
      detail.reload()
    }
  }

  const deleteTask = async () => {
    if (!window.confirm(`Delete "${task.title}"? This can't be undone.`)) return
    if (await run(() => remove(`/tasks/${id}`), 'Task deleted')) navigate('/tasks', { replace: true })
  }

  const facts = [
    ['Assigned to', task.assigneeName || 'Nobody'],
    ['Created by', task.creatorName],
    ['Due date', `${formatDate(task.dueDate)}${task.overdue ? ' (overdue)' : ''}`],
    ['Priority', PRIORITIES[task.priority]],
    ['Category', task.category || 'None'],
    ['Team', task.teamName
      ? <Link to={`/teams/${task.teamId}`} className="underline underline-offset-4">{task.teamName}</Link>
      : 'None'],
  ]

  return (
    <Page
      title={task.title}
      back={back}
      actions={
        <>
          {mine && task.status === 'new' && (
            <button type="button" disabled={busy} onClick={() => setStatus('accepted', 'Task accepted')} className="btn-gradient">Accept task</button>
          )}
          {mine && task.status === 'accepted' && (
            <button type="button" disabled={busy} onClick={() => setStatus('active', 'Task is in progress')} className="btn-gradient">Start working</button>
          )}
          {mine && task.status === 'active' && (
            <>
              <button type="button" disabled={busy} onClick={() => setFailing(true)} className="btn-danger">Can't finish</button>
              <button type="button" disabled={busy} onClick={() => setStatus('completed', 'Task completed')} className="btn-gradient">Mark as done</button>
            </>
          )}
          {task.canManage && finished && (
            <button type="button" disabled={busy} onClick={() => setStatus('active', 'Task reopened')} className="btn-ghost">Reopen</button>
          )}
          {task.canManage && !finished && <Link to={`/tasks/${id}/edit`} className="btn-ghost">Edit or reassign</Link>}
          {task.canManage && (isAdmin || task.status === 'new') && (
            <button type="button" disabled={busy} onClick={deleteTask} className="btn-danger">Delete</button>
          )}
        </>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-2 text-lg font-bold">Description</h2>
            <p className="leading-relaxed break-words whitespace-pre-wrap">
              {task.description || <span className="text-muted">No description.</span>}
            </p>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-bold">Comments and history</h2>
            <ul className="space-y-4">
              {activity.map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <Avatar name={entry.userName} className="h-8 w-8 text-xs" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p>
                      <span className="font-semibold">{entry.userName}</span>{' '}
                      {entry.kind !== 'comment' && <span className="text-muted">{describe(entry)}</span>}{' '}
                      <span className="text-xs text-muted">{formatTime(entry.createdAt)}</span>
                    </p>
                    {entry.kind === 'comment' && (
                      <p className="mt-1 rounded-xl bg-surface-2 px-3 py-2 break-words whitespace-pre-wrap">{entry.body}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <form onSubmit={sendComment} className="mt-5 space-y-3 border-t border-line pt-5">
              <textarea
                value={comment} onChange={(event) => setComment(event.target.value)} rows={2} maxLength={2000} required
                placeholder="Write an update or a question" aria-label="Comment" className="field"
              />
              <button type="submit" disabled={busy || !comment.trim()} className="btn-gradient">Add comment</button>
            </form>
          </section>
        </div>

        <dl className="card space-y-4 p-5 sm:p-6">
          <div>
            <dt className="mb-1 text-sm text-muted">Status</dt>
            <dd><StatusBadge status={task.status} /></dd>
          </div>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {failing && (
        <FormModal
          title="What went wrong?" submitLabel="Mark as failed" busy={busy} onClose={() => setFailing(false)}
          onSubmit={({ note }) => setStatus('failed', 'Task marked as failed', note)}
        >
          <Field as="textarea" label="Reason" name="note" rows={3} maxLength={1000} hint="The person who created the task will see this." required />
        </FormModal>
      )}
    </Page>
  )
}
