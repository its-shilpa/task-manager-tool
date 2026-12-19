import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { patch, post } from '../lib/api'
import { TEAM_ROLES } from '../utils/status'
import Avatar from '../components/ui/Avatar'
import { Field, FormModal, PasswordModal } from '../components/ui/Form'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'

// Admin: all accounts of the company.
export default function People() {
  const { currentUser } = useAuth()
  const list = useApi('/users', ['task', 'team'])
  const teams = useApi('/teams', ['team'])
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null) // null | {} for a new person | a person
  const [account, setAccount] = useState(null)
  const [busy, run] = useAction()

  const save = async (form) => {
    const result = await run(
      () => (editing.id ? patch(`/users/${editing.id}`, form) : post('/users', form)),
      editing.id ? 'Saved' : 'Account created'
    )
    if (!result) return
    if (!editing.id) setAccount(result)
    setEditing(null)
    list.reload()
  }

  const toggleActive = async (person) => {
    const warning = person.open ? ` ${person.open} open task(s) must be given to somebody else.` : ''
    if (person.isActive && !window.confirm(`Block ${person.name}? They are logged out immediately.${warning}`)) return
    if (await run(() => patch(`/users/${person.id}`, { isActive: !person.isActive }), person.isActive ? 'Account blocked' : 'Account active again')) {
      list.reload()
    }
  }

  const resetPassword = async (person) => {
    if (!window.confirm(`Create a new temporary password for ${person.name}? The old one stops working.`)) return
    const result = await run(() => post(`/users/${person.id}/reset-password`))
    if (result) {
      setAccount(result)
      list.reload()
    }
  }

  return (
    <Page
      title="People"
      subtitle="Everyone in the company. Choose managers and team leaders inside a team."
      actions={
        <button type="button" onClick={() => setEditing({})} className="btn-gradient">
          <Icon name="plus" className="h-4 w-4" />
          New person
        </button>
      }
    >
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by name, email or job title"
        aria-label="Search people"
        className="field mb-4 max-w-md"
      />

      <Loaded from={list}>
        {({ users }) => (
          <ul className="card divide-y divide-line">
            {users
              .filter((person) =>
                `${person.name} ${person.email} ${person.position}`.toLowerCase().includes(search.trim().toLowerCase())
              )
              .map((person) => (
                <li key={person.id} className={`flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center ${person.isActive ? '' : 'opacity-60'}`}>
                  <div className="flex min-w-0 flex-1 gap-3">
                    <Avatar name={person.name} className="h-11 w-11" />
                    <div className="min-w-0">
                      <p className="font-bold">
                        {person.name}
                        {person.role === 'company_admin' && <Tag>Admin</Tag>}
                        {!person.isActive && <Tag>Blocked</Tag>}
                        {person.isActive && person.passwordPending && <Tag>Not logged in yet</Tag>}
                      </p>
                      <p className="truncate text-sm text-muted">{[person.position, person.email].filter(Boolean).join(', ')}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {person.teams.map((team) => (
                          <Link key={team.id} to={`/teams/${team.id}`} className="rounded-lg bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted hover:text-fg">
                            {team.name}{team.role !== 'member' && `: ${TEAM_ROLES[team.role]}`}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-muted lg:w-40">{person.open} open, {person.completed} completed</p>
                  {person.id !== currentUser.id && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setEditing(person)} className="btn-ghost">Edit</button>
                      {person.isActive && (
                        <button type="button" disabled={busy} onClick={() => resetPassword(person)} className="btn-ghost">Reset password</button>
                      )}
                      <button type="button" disabled={busy} onClick={() => toggleActive(person)} className={person.isActive ? 'btn-danger' : 'btn-ghost'}>
                        {person.isActive ? 'Block' : 'Activate'}
                      </button>
                    </div>
                  )}
                </li>
              ))}
          </ul>
        )}
      </Loaded>

      {editing && (
        <FormModal
          title={editing.id ? `Edit ${editing.name}` : 'New person'}
          submitLabel={editing.id ? 'Save' : 'Create account'}
          busy={busy}
          onClose={() => setEditing(null)}
          onSubmit={save}
        >
          <Field label="Name" name="name" defaultValue={editing.name} maxLength={150} required />
          {!editing.id && <Field label="Email" name="email" type="email" maxLength={255} required />}
          <Field label="Job title" name="position" defaultValue={editing.position} maxLength={100} placeholder="Example: Frontend Developer" />
          <Field as="select" label="Access" name="role" defaultValue={editing.role || 'employee'} hint="An admin can see and change everything in the company.">
            <option value="employee">Employee</option>
            <option value="company_admin">Company admin</option>
          </Field>
          {!editing.id && (
            <Field as="select" label="Department" name="teamId" defaultValue="">
              <option value="">None for now</option>
              {teams.data?.teams.filter((team) => team.kind === 'department').map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </Field>
          )}
        </FormModal>
      )}
      {account && <PasswordModal account={account} onClose={() => setAccount(null)} />}
    </Page>
  )
}

const Tag = ({ children }) => (
  <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted">{children}</span>
)
