import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { patch, post } from '../lib/api'
import { todayISO } from '../utils/format'
import { CATEGORIES, isLead, PRIORITIES, TEAM_KINDS } from '../utils/status'
import { Field } from '../components/ui/Form'
import Page, { Loaded } from '../components/ui/Page'

// /tasks/new creates a task, /tasks/:id/edit changes one.
export default function TaskForm() {
  const { id } = useParams()
  const existing = useApi(id ? `/tasks/${id}` : null)

  if (!id) return <Editor />
  if (existing.data) return <Editor key={id} task={existing.data.task} />
  return <Page title="Edit task"><Loaded from={existing}>{() => null}</Loaded></Page>
}

function Editor({ task }) {
  const { isAdmin } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [busy, run] = useAction()

  // The team decides who can get the task. It stays the same when editing.
  const [teamId, setTeamId] = useState(task?.teamId || params.get('teamId') || '')
  const [assignedTo, setAssignedTo] = useState(task?.assigneeId || '')

  const allTeams = useApi('/teams')
  const team = useApi(teamId ? `/teams/${teamId}` : null)
  const directory = useApi(!teamId && isAdmin ? '/users/directory' : null)

  const teams = (allTeams.data?.teams || []).filter((item) => isAdmin || isLead(item.myRole))
  const people = teamId
    ? (team.data?.members || []).filter((person) => team.data.team.canManage || person.role !== 'manager')
    : directory.data?.users || []

  const handleSubmit = async (event) => {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    const result = await run(
      () => (task ? patch(`/tasks/${task.id}`, form) : post('/tasks', form)),
      task ? 'Task saved' : 'Task assigned'
    )
    if (result) navigate(`/tasks/${task?.id || result.id}`, { replace: true })
  }

  return (
    <Page
      title={task ? 'Edit task' : 'New task'}
      subtitle={task ? 'If you choose another person, the task starts again as new.' : 'Describe the work and choose who does it.'}
    >
      <form onSubmit={handleSubmit} className="card grid max-w-3xl gap-5 p-5 sm:grid-cols-2 sm:p-7">
        <Field
          className="sm:col-span-2" label="Title" name="title" defaultValue={task?.title}
          placeholder="Example: Build the login page" maxLength={200} required
        />

        {!task && (
          <Field
            as="select" label="Team" name="teamId" value={teamId} required={!isAdmin}
            onChange={(event) => {
              setTeamId(event.target.value)
              setAssignedTo('')
            }}
            hint="The task is also announced in the team chat."
          >
            <option value="">{isAdmin ? 'No team, only one person' : 'Choose a team'}</option>
            {teams.map((item) => (
              <option key={item.id} value={item.id}>{item.name} ({TEAM_KINDS[item.kind].label})</option>
            ))}
          </Field>
        )}

        <Field
          as="select" label="Assign to" name="assignedTo" value={assignedTo} required
          onChange={(event) => setAssignedTo(event.target.value)}
        >
          <option value="">Choose a person</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>{person.name}{person.position && ` (${person.position})`}</option>
          ))}
        </Field>

        <Field
          label="Due date" name="dueDate" type="date" defaultValue={task?.dueDate || ''} required
          min={task?.dueDate < todayISO() ? task.dueDate : todayISO()}
        />
        <Field as="select" label="Priority" name="priority" defaultValue={task?.priority || 'medium'}>
          {Object.entries(PRIORITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field as="select" label="Category" name="category" defaultValue={task?.category || CATEGORIES[0]}>
          {[...new Set([...CATEGORIES, task?.category].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}
        </Field>
        <Field
          as="textarea" className="sm:col-span-2" label="Description" name="description" rows={5}
          defaultValue={task?.description || ''} maxLength={5000}
          placeholder="What needs to be done, and what does done look like?"
        />

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => navigate(-1)} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-gradient">{task ? 'Save' : 'Create task'}</button>
        </div>
      </form>
    </Page>
  )
}
