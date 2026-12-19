import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useApi from '../hooks/useApi'
import { STATUS_META, STATUS_ORDER } from '../utils/status'
import EmptyState from '../components/ui/EmptyState'
import FilterTabs from '../components/ui/FilterTabs'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'
import TaskList from '../components/ui/TaskList'

// All filters live in the address, so a filtered list can be bookmarked or shared.
export default function Tasks() {
  const { currentUser, isAdmin, isSuper } = useAuth()
  const [params, setParams] = useSearchParams()
  const teams = useApi('/teams', ['team'])
  const [search, setSearch] = useState(params.get('search') || '')

  const status = params.get('status') || ''
  const teamId = params.get('teamId') || ''
  // Employees start with their own tasks, admins with everything
  const view = params.get('view') || (isAdmin || teamId ? 'all' : 'mine')
  const page = Number(params.get('page')) || 1

  const update = (changes) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      next.delete('page')
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace: true })

  // Search shortly after the last key press, not for every letter
  useEffect(() => {
    if (search === (params.get('search') || '')) return
    const timer = setTimeout(() => update({ search }), 300)
    return () => clearTimeout(timer)
  })

  const query = new URLSearchParams({ view, status, teamId, search: params.get('search') || '', page })
  const list = useApi(`/tasks?${query}`, ['task'])
  const counts = list.data?.counts

  const tabs = [
    { value: '', label: 'All', count: counts?.total ?? 0 },
    ...STATUS_ORDER.map((value) => ({ value, label: STATUS_META[value].label, count: counts?.[value] ?? 0 })),
  ]

  return (
    <Page
      title="Tasks"
      subtitle={view === 'mine' ? 'Everything assigned to you.' : isAdmin ? 'Every task in the company.' : 'All tasks of your teams.'}
      actions={
        (isAdmin || currentUser.leadRole) && (
          <Link to="/tasks/new" className="btn-gradient"><Icon name="plus" className="h-4 w-4" />New task</Link>
        )
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <input
          type="search" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Search title or person" aria-label="Search tasks" maxLength={100} className="field"
        />
        {!isSuper && (
          <select value={view} onChange={(event) => update({ view: event.target.value })} aria-label="Whose tasks" className="field">
            <option value="mine">Assigned to me</option>
            <option value="all">{isAdmin ? 'Whole company' : 'All in my teams'}</option>
          </select>
        )}
        <select value={teamId} onChange={(event) => update({ teamId: event.target.value })} aria-label="Team" className="field">
          <option value="">All teams</option>
          {teams.data?.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
      </div>

      <FilterTabs tabs={tabs} active={status} onChange={(value) => update({ status: value })} />
      {status === 'overdue' && (
        <p className="mt-4 text-sm font-semibold text-rose-600 dark:text-rose-300">Showing overdue tasks only.</p>
      )}

      <div className="mt-5">
        <Loaded from={list}>
          {({ tasks, hasMore }) => (
            <>
              {tasks.length === 0
                ? <EmptyState icon="clipboard" title="No tasks here" text="Nothing matches this view right now." />
                : <TaskList tasks={tasks} />}
              {(page > 1 || hasMore) && (
                <div className="mt-5 flex items-center justify-center gap-4">
                  <button type="button" disabled={page === 1} onClick={() => update({ page: String(page - 1) })} className="btn-ghost disabled:opacity-40">Previous</button>
                  <span className="text-sm text-muted">Page {page}</span>
                  <button type="button" disabled={!hasMore} onClick={() => update({ page: String(page + 1) })} className="btn-ghost disabled:opacity-40">Next</button>
                </div>
              )}
            </>
          )}
        </Loaded>
      </div>
    </Page>
  )
}
