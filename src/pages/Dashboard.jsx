import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useApi from '../hooks/useApi'
import { firstName, percent } from '../utils/format'
import { TEAM_KINDS } from '../utils/status'
import { StatusFlow, TrendChart } from '../components/ui/Charts'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'
import ProgressBar from '../components/ui/ProgressBar'
import StatCard from '../components/ui/StatCard'
import TaskList from '../components/ui/TaskList'

// One page, three views. The server decides which data each role gets.
//   admin              -> numbers of the whole company, all teams
//   manager, team lead -> own tasks plus the teams they lead
//   employee           -> own tasks
export default function Dashboard() {
  const { currentUser, isAdmin } = useAuth()
  const dashboard = useApi('/dashboard', ['task', 'team'])
  const leads = isAdmin || Boolean(currentUser.leadRole)

  return (
    <Page
      title={isAdmin ? 'Company overview' : `Hi ${firstName(currentUser.name)}`}
      subtitle={
        isAdmin
          ? 'How the whole company is doing right now.'
          : leads
            ? 'Your own work and the teams you lead.'
            : 'Here is what is on your plate.'
      }
      actions={
        leads && (
          <Link to="/tasks/new" className="btn-primary">
            <Icon name="plus" className="h-4 w-4" />
            New task
          </Link>
        )
      }
    >
      <Loaded from={dashboard}>
        {({ company, mine, teams, upcoming, trend }) => {
          const counts = company || mine
          const link = company ? '/tasks?' : '/tasks?view=mine&'
          const done = percent(counts.completed, counts.total)
          return (
            <div className="space-y-6">
              <section className="hud card p-5 sm:p-6">
                <div className="mb-5 flex items-end justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold">{company ? 'Work in the company' : 'Your work'}</h2>
                    <p className="mt-1 text-sm text-muted">{counts.completed} of {counts.total} tasks completed</p>
                  </div>
                  <p className="text-5xl leading-none font-extrabold text-gradient">{done}%</p>
                </div>
                <StatusFlow counts={counts} link={link} />
              </section>

              <div className="grid gap-4 lg:grid-cols-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                  {company && <Link to="/people"><StatCard label="People" value={company.people} icon="users" className="h-full" /></Link>}
                  {company && <Link to="/teams"><StatCard label="Teams" value={company.teams} icon="layers" className="h-full" /></Link>}
                  {!company && <Link to="/tasks?view=mine"><StatCard label="Open tasks" value={counts.new + counts.accepted + counts.active} icon="clipboard" className="h-full" /></Link>}
                  <Link to={`${link}status=overdue`}><StatCard label="Overdue" value={counts.overdue} icon="calendar" alert className="h-full" /></Link>
                </div>
                <div className="card p-5 sm:p-6 lg:col-span-2">
                  <TrendChart days={trend} scope={company ? 'whole company' : leads ? 'you and your teams' : 'your tasks'} />
                </div>
              </div>

              {teams.length > 0 && (
                <section>
                  <h2 className="mb-3 text-lg font-bold">{company ? 'Teams' : 'Teams you lead'}</h2>
                  <ul className="card divide-y divide-line overflow-hidden">
                    {teams.map((team) => (
                      <li key={team.id}>
                        <Link to={`/teams/${team.id}`} className="grid gap-3 px-5 py-4 transition hover:bg-surface-2 sm:grid-cols-2 sm:items-center">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{team.name}</p>
                            <p className="text-sm text-muted">
                              {TEAM_KINDS[team.kind].label}, {team.completed} of {team.total} done
                              {team.overdue > 0 && (
                                <span className="font-semibold text-rose-600 dark:text-rose-300">, {team.overdue} overdue</span>
                              )}
                            </p>
                          </div>
                          <ProgressBar value={percent(team.completed, team.total)} label={`${team.name} progress`} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section>
                <h2 className="mb-3 text-lg font-bold">Next due</h2>
                {upcoming.length === 0 ? (
                  <EmptyState icon="clipboard" title="No open tasks" text="New work will show up here." />
                ) : (
                  <TaskList tasks={upcoming} />
                )}
              </section>
            </div>
          )
        }}
      </Loaded>
    </Page>
  )
}
