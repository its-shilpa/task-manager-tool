import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { patch, put, remove } from '../lib/api'
import { percent } from '../utils/format'
import { TEAM_KINDS, TEAM_ROLES } from '../utils/status'
import Avatar from '../components/ui/Avatar'
import EmptyState from '../components/ui/EmptyState'
import { Field, FormModal } from '../components/ui/Form'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'
import ProgressBar from '../components/ui/ProgressBar'
import TaskList from '../components/ui/TaskList'

export default function TeamDetail() {
  const { id } = useParams()
  const { isAdmin } = useAuth()
  const detail = useApi(`/teams/${id}`, ['team', 'task'])
  const tasks = useApi(`/tasks?teamId=${id}`, ['task'])
  const [dialog, setDialog] = useState(null) // null | 'add' | 'edit'
  const candidates = useApi(dialog === 'add' ? `/teams/${id}/candidates` : null)
  const [busy, run] = useAction()

  const team = detail.data?.team
  const back = { to: '/teams', label: 'Teams' }
  if (!team) return <Page title="Team" back={back}><Loaded from={detail}>{() => null}</Loaded></Page>

  // Which team roles the current user may hand out
  const roles = isAdmin ? ['member', 'team_lead', 'manager'] : team.canManage ? ['member', 'team_lead'] : ['member']

  const act = async (action, message) => {
    if (await run(action, message)) {
      setDialog(null)
      detail.reload()
    }
  }

  const archive = () => {
    if (!team.isArchived && !window.confirm(`Archive ${team.name}? Its members no longer see it. You can restore it later.`)) return
    act(() => patch(`/teams/${id}`, { isArchived: !team.isArchived }), team.isArchived ? 'Team restored' : 'Team archived')
  }

  const removeMember = (member) => {
    if (!window.confirm(`Remove ${member.name} from ${team.name}?`)) return
    act(() => remove(`/teams/${id}/members/${member.id}`), `${member.name} removed`)
  }

  return (
    <Page
      title={team.name}
      subtitle={team.description || TEAM_KINDS[team.kind].label}
      back={back}
      actions={
        <>
          <Link to={`/chat/teams/${id}`} className="btn-ghost"><Icon name="chat" className="h-4 w-4" />Chat</Link>
          {team.canManage && <button type="button" onClick={() => setDialog('edit')} className="btn-ghost">Edit</button>}
          {isAdmin && (
            <button type="button" disabled={busy} onClick={archive} className="btn-ghost">{team.isArchived ? 'Restore' : 'Archive'}</button>
          )}
          {team.canLead && !team.isArchived && (
            <Link to={`/tasks/new?teamId=${id}`} className="btn-gradient"><Icon name="plus" className="h-4 w-4" />New task</Link>
          )}
        </>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-5">
        <section className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">People</h2>
            {team.canLead && !team.isArchived && (
              <button type="button" onClick={() => setDialog('add')} className="btn-ghost"><Icon name="plus" className="h-4 w-4" />Add</button>
            )}
          </div>
          {detail.data.members.length === 0 ? (
            <EmptyState icon="users" title="Nobody here yet" text="Add people, then give them tasks." />
          ) : (
            <ul className="card divide-y divide-line">
              {detail.data.members.map((member) => {
                const editable = !team.isArchived && roles.includes(member.role)
                return (
                  <li key={member.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={member.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{member.name}</p>
                        <p className="truncate text-sm text-muted">{member.position}</p>
                      </div>
                      {editable && roles.length > 1 ? (
                        <select
                          value={member.role}
                          disabled={busy}
                          onChange={(event) => act(() => put(`/teams/${id}/members/${member.id}`, { role: event.target.value }), 'Role changed')}
                          aria-label={`Role of ${member.name}`}
                          className="field w-auto py-1.5 text-sm"
                        >
                          {roles.map((role) => <option key={role} value={role}>{TEAM_ROLES[role]}</option>)}
                        </select>
                      ) : (
                        <span className="text-sm text-muted">{TEAM_ROLES[member.role]}</span>
                      )}
                      {team.canLead && editable && (
                        <button type="button" disabled={busy} onClick={() => removeMember(member)} className="btn-ghost h-9 w-9 shrink-0 p-0" aria-label={`Remove ${member.name}`}>
                          <Icon name="x" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {team.canLead && (
                      <div className="mt-3">
                        <p className="mb-2 text-sm text-muted">
                          {member.completed} of {member.total} done, {member.open} open
                          {member.overdue > 0 && <span className="font-semibold text-rose-600 dark:text-rose-300">, {member.overdue} overdue</span>}
                        </p>
                        <ProgressBar value={percent(member.completed, member.total)} label={`${member.name} progress`} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-3">
          <div className="mb-3 flex min-h-10 items-center justify-between">
            <h2 className="text-lg font-bold">Tasks</h2>
            <Link to={`/tasks?teamId=${id}`} className="text-sm font-semibold text-muted hover:text-fg">See all</Link>
          </div>
          <Loaded from={tasks}>
            {(data) =>
              data.tasks.length === 0
                ? <EmptyState icon="clipboard" title="No tasks yet" text="Tasks of this team will show up here." />
                : <TaskList tasks={data.tasks.slice(0, 10)} />
            }
          </Loaded>
        </section>
      </div>

      {dialog === 'add' && (
        <FormModal
          title={`Add to ${team.name}`} submitLabel="Add" busy={busy} onClose={() => setDialog(null)}
          onSubmit={({ userId, role }) => act(() => put(`/teams/${id}/members/${userId}`, { role }), 'Person added')}
        >
          <Field
            as="select" label="Person" name="userId" required
            hint={isAdmin ? undefined : 'You can add people from the teams you lead.'}
          >
            <option value="">{candidates.data ? 'Choose a person' : 'Loading...'}</option>
            {candidates.data?.users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}{user.position && ` (${user.position})`}</option>
            ))}
          </Field>
          <Field as="select" label="Role in this team" name="role">
            {roles.map((role) => <option key={role} value={role}>{TEAM_ROLES[role]}</option>)}
          </Field>
        </FormModal>
      )}
      {dialog === 'edit' && (
        <FormModal
          title="Edit team" submitLabel="Save" busy={busy} onClose={() => setDialog(null)}
          onSubmit={(form) => act(() => patch(`/teams/${id}`, form), 'Saved')}
        >
          <Field label="Name" name="name" defaultValue={team.name} maxLength={120} required />
          <Field as="textarea" label="Description" name="description" defaultValue={team.description} rows={3} maxLength={1000} />
        </FormModal>
      )}
    </Page>
  )
}
