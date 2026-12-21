import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useApi from '../hooks/useApi'
import { firstName, percent } from '../utils/format'
import { TEAM_KINDS } from '../utils/status'
import { CompletionRing, StatusFlow, TrendChart } from '../components/ui/Charts'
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
          const open = counts.new + counts.accepted + counts.active
          return (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="grid gap-4 sm:grid-cols-3 lg:col-span-8">
                  {/* Hero: the number that matters most */}
                  <Link to={company ? "/tasks" : "/tasks?view=mine"} className="tile-hero flex min-h-56 flex-col justify-between p-6 sm:col-span-3 sm:p-7">
                    <div className="flex items-start justify-between gap-4">
                      <p className="eyebrow">{company ? 'Open tasks in the company' : 'Your open tasks'}</p>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">
                        <Icon name="arrowRight" className="h-4 w-4 -rotate-45" />
                      </span>
                    </div>
                    <div>
                      <p className="figure text-7xl sm:text-8xl">{open}</p>
                      <p className="mt-3 text-sm text-white/85">
                        {counts.active} in progress, {counts.accepted} accepted, {counts.new} not started yet
                      </p>
                    </div>
                  </Link>

                  {company ? (
                    <>
                      <Link to="/people"><StatCard label="People" value={company.people} icon="users" tone="soft" className="h-full" /></Link>
                      <Link to="/teams"><StatCard label="Teams" value={company.teams} icon="layers" className="h-full" /></Link>
                    </>
                  ) : (
                    <>
                      <Link to={`${link}status=active`}><StatCard label="In progress" value={counts.active} icon="play" tone="soft" className="h-full" /></Link>
                      <Link to={`${link}status=new`}><StatCard label="Not started" value={counts.new} icon="clipboard" className="h-full" /></Link>
                    </>
                  )}
                  <Link to={`${link}status=overdue`}><StatCard label="Overdue" value={counts.overdue} icon="calendar" alert className="h-full" /></Link>
                </div>

                <section className="card p-6 lg:col-span-4">
                  <p className="eyebrow">Progress</p>
                  <h2 className="page-title mt-1 mb-5 text-3xl">{company ? 'Company work' : 'Your work'}</h2>
                  <CompletionRing completed={counts.completed} total={counts.total} />
                </section>
              </div>

              <section className="card p-5 sm:p-6">
                <div className="mb-5">
                  <p className="eyebrow">Workflow</p>
                  <h2 className="page-title mt-1 text-3xl">Where every task is</h2>
                </div>
                <StatusFlow counts={counts} link={link} />
              </section>

              <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
                <section className={`card p-5 sm:p-6 ${teams.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                  <TrendChart days={trend} scope={company ? 'whole company' : leads ? 'you and your teams' : 'your tasks'} />
                </section>

                {teams.length > 0 && (
                  <section className="card p-5 sm:p-6 lg:col-span-5">
                    <p className="eyebrow">{company ? 'All teams' : 'Teams you lead'}</p>
                    <h2 className="page-title mt-1 mb-4 text-3xl">Team progress</h2>
                    <ul className="space-y-2">
                      {teams.map((team) => {
                        const value = percent(team.completed, team.total)
                        return (
                          <li key={team.id}>
                            <Link to={`/teams/${team.id}`} className="tile block px-4 py-3 transition hover:brightness-[0.97] dark:hover:brightness-125">
                              <div className="mb-2 flex items-baseline justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold">{team.name}</p>
                                  <p className="text-xs text-muted">
                                    {TEAM_KINDS[team.kind].label}, {team.completed} of {team.total} done
                                    {team.overdue > 0 && (
                                      <span className="font-semibold text-rose-600 dark:text-rose-300">, {team.overdue} overdue</span>
                                    )}
                                  </p>
                                </div>
                                <span className="figure text-2xl">{value}%</span>
                              </div>
                              <ProgressBar value={value} label={`${team.name} progress`} />
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )}
              </div>

              <section className="pt-2">
                <p className="eyebrow">Coming up</p>
                <h2 className="page-title mt-1 mb-4 text-3xl">Next due</h2>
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
