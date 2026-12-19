import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { post } from '../lib/api'
import { percent } from '../utils/format'
import { TEAM_KINDS, TEAM_ROLES } from '../utils/status'
import EmptyState from '../components/ui/EmptyState'
import { Field, FormModal } from '../components/ui/Form'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'
import ProgressBar from '../components/ui/ProgressBar'

export default function Teams() {
  const { currentUser, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [archived, setArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const [busy, run] = useAction()
  const list = useApi(`/teams${archived ? '?archived=true' : ''}`, ['team', 'task'])
  const people = useApi(creating && isAdmin ? '/users/directory' : null)

  const canCreate = isAdmin || currentUser.leadRole === 'manager'

  const create = async (form) => {
    const result = await run(() => post('/teams', form), 'Team created')
    if (result) navigate(`/teams/${result.id}`)
  }

  return (
    <Page
      title={isAdmin ? 'Teams' : 'My teams'}
      subtitle="Departments, projects and groups. Each one has its own people, tasks and chat."
      actions={
        <>
          {isAdmin && (
            <button type="button" onClick={() => setArchived(!archived)} className="btn-ghost">
              {archived ? 'Show active' : 'Show archived'}
            </button>
          )}
          {canCreate && (
            <button type="button" onClick={() => setCreating(true)} className="btn-gradient">
              <Icon name="plus" className="h-4 w-4" />
              {isAdmin ? 'New team' : 'New group'}
            </button>
          )}
        </>
      }
    >
      <Loaded from={list}>
        {({ teams }) =>
          teams.length === 0 ? (
            <EmptyState
              icon="layers"
              title={archived ? 'Nothing is archived' : 'No teams yet'}
              text={isAdmin ? 'Create a department or project, then add people to it.' : 'You will see your teams here once somebody adds you.'}
            />
          ) : (
            <div className="space-y-8">
              {Object.entries(TEAM_KINDS).map(([kind, meta]) => {
                const items = teams.filter((team) => team.kind === kind)
                if (items.length === 0) return null
                return (
                  <section key={kind}>
                    <h2 className="mb-3 text-lg font-bold">{meta.plural}</h2>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {items.map((team) => <TeamCard key={team.id} team={team} icon={meta.icon} />)}
                    </div>
                  </section>
                )
              })}
            </div>
          )
        }
      </Loaded>

      {creating && (
        <FormModal title={isAdmin ? 'New team' : 'New group'} submitLabel="Create" busy={busy} onClose={() => setCreating(false)} onSubmit={create}>
          {isAdmin ? (
            <Field as="select" label="Type" name="kind">
              {Object.entries(TEAM_KINDS).map(([kind, { label }]) => <option key={kind} value={kind}>{label}</option>)}
            </Field>
          ) : (
            <input type="hidden" name="kind" value="group" />
          )}
          <Field label="Name" name="name" maxLength={120} required />
          <Field as="textarea" label="Description" name="description" rows={3} maxLength={1000} />
          {isAdmin && (
            <Field as="select" label="Manager" name="managerId" defaultValue="" hint="You can also choose the manager later.">
              <option value="">No manager yet</option>
              {people.data?.users.map((user) => (
                <option key={user.id} value={user.id}>{user.name}{user.position && ` (${user.position})`}</option>
              ))}
            </Field>
          )}
        </FormModal>
      )}
    </Page>
  )
}

function TeamCard({ team, icon }) {
  const progress = percent(team.completed, team.total)
  return (
    <Link to={`/teams/${team.id}`} className="card flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-blue-500/35">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
          <Icon name={icon} />
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-bold">{team.name}</h3>
          <p className="text-sm text-muted">
            {team.members} {team.members === 1 ? 'person' : 'people'}
            {team.myRole && `, you are ${TEAM_ROLES[team.myRole].toLowerCase()}`}
          </p>
        </div>
      </div>
      <p className="mt-4 mb-4 line-clamp-2 text-sm text-muted">
        {team.leads.length ? `Led by ${team.leads.map((lead) => lead.name).join(', ')}` : 'No manager yet'}
      </p>
      <div className="mt-auto">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-muted">{team.completed} of {team.total} tasks done</span>
          <span className="font-bold tabular-nums">{progress}%</span>
        </div>
        <ProgressBar value={progress} label={`${team.name} progress`} />
      </div>
    </Link>
  )
}
