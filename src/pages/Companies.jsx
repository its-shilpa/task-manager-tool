import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { patch, post } from '../lib/api'
import { percent } from '../utils/format'
import { Field, FormModal, PasswordModal } from '../components/ui/Form'
import EmptyState from '../components/ui/EmptyState'
import Icon from '../components/ui/Icon'
import Page, { Loaded } from '../components/ui/Page'
import ProgressBar from '../components/ui/ProgressBar'
import StatCard from '../components/ui/StatCard'

// Dashboard of the super admin: all companies on the platform.
export default function Companies() {
  const { openCompany } = useAuth()
  const navigate = useNavigate()
  const list = useApi('/companies')
  const platform = useApi('/dashboard/platform')
  const [creating, setCreating] = useState(false)
  const [account, setAccount] = useState(null)
  const [busy, run] = useAction()

  const refresh = () => {
    list.reload()
    platform.reload()
  }

  const create = async (form) => {
    const result = await run(() => post('/companies', form), 'Company created')
    if (!result) return
    setCreating(false)
    setAccount(result)
    refresh()
  }

  const open = (company) => {
    openCompany({ id: company.id, name: company.name })
    navigate('/dashboard')
  }

  const toggle = async (company) => {
    const suspend = company.status === 'active'
    if (suspend && !window.confirm(`Suspend ${company.name}? All its people are logged out until you activate it again.`)) return
    const status = suspend ? 'suspended' : 'active'
    if (await run(() => patch(`/companies/${company.id}`, { status }), suspend ? 'Company suspended' : 'Company activated')) {
      refresh()
    }
  }

  return (
    <Page
      title="All companies"
      subtitle="Open a company to see and manage everything in it."
      actions={
        <button type="button" onClick={() => setCreating(true)} className="btn-gradient">
          <Icon name="plus" className="h-4 w-4" />
          New company
        </button>
      }
    >
      {platform.data && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Active companies" value={platform.data.counts.companies} icon="building" />
          <StatCard label="People" value={platform.data.counts.people} icon="users" />
          <StatCard label="Tasks" value={platform.data.counts.total} icon="clipboard" />
          <StatCard label="Overdue" value={platform.data.counts.overdue} icon="alert" gradient="from-rose-500 to-pink-600" />
        </div>
      )}

      <Loaded from={list}>
        {({ companies }) =>
          companies.length === 0 ? (
            <EmptyState icon="building" title="No companies yet" text="Create the first company and its admin." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {companies.map((company) => {
                const progress = percent(company.completed, company.total)
                return (
                  <article key={company.id} className="card flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold">{company.name}</h2>
                        <p className="text-sm text-muted">{company.plan || 'No plan'}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
                        company.status === 'active'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                      }`}>
                        {company.status}
                      </span>
                    </div>
                    <p className="my-4 text-sm text-muted">
                      {company.people} people, {company.teams} teams, {company.total} tasks
                    </p>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-muted">Tasks completed</span>
                      <span className="font-bold tabular-nums">{progress}%</span>
                    </div>
                    <ProgressBar value={progress} label={`${company.name} progress`} />
                    <div className="mt-5 flex gap-2">
                      <button type="button" onClick={() => open(company)} className="btn-gradient flex-1">Open</button>
                      <button type="button" disabled={busy} onClick={() => toggle(company)} className={company.status === 'active' ? 'btn-danger' : 'btn-ghost'}>
                        {company.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )
        }
      </Loaded>

      {creating && (
        <FormModal title="New company" submitLabel="Create company" busy={busy} onClose={() => setCreating(false)} onSubmit={create}>
          <Field label="Company name" name="name" maxLength={150} required />
          <Field label="Name of the company admin" name="adminName" maxLength={150} required />
          <Field label="Email of the company admin" name="adminEmail" type="email" maxLength={255} required />
        </FormModal>
      )}
      {account && <PasswordModal account={account} onClose={() => setAccount(null)} />}
    </Page>
  )
}
