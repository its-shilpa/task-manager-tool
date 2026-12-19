import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import useAction from '../hooks/useAction'
import { roleLabel } from '../utils/status'
import { Field } from '../components/ui/Form'
import Page from '../components/ui/Page'

export default function Account() {
  const { currentUser, changePassword } = useAuth()
  const navigate = useNavigate()
  const [busy, run] = useAction()
  const [error, setError] = useState('')
  const forced = currentUser.mustChangePassword

  const handleSubmit = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const { current, next, repeat } = Object.fromEntries(new FormData(form))

    if (next !== repeat) {
      setError('The two new passwords are not the same.')
      return
    }
    setError('')
    if (await run(() => changePassword(current, next), 'Password changed')) {
      form.reset()
      if (forced) navigate('/', { replace: true })
    }
  }

  return (
    <Page
      title={forced ? 'Choose your password' : 'My account'}
      subtitle={forced ? 'You logged in with a temporary password. Set your own to continue.' : undefined}
    >
      {!forced && (
        <dl className="card mb-6 grid max-w-xl gap-4 p-6 sm:grid-cols-2">
          {[
            ['Name', currentUser.name],
            ['Email', currentUser.email],
            ['Role', roleLabel(currentUser)],
            ['Job title', currentUser.position || 'Not set'],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="truncate font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <form onSubmit={handleSubmit} className="card max-w-xl space-y-4 p-6">
        {!forced && <h2 className="text-lg font-bold">Change password</h2>}
        {/* Hidden field: lets password managers save the login under the right name */}
        <input type="email" name="email" autoComplete="username" value={currentUser.email} readOnly hidden />
        <Field
          label={forced ? 'Temporary password' : 'Current password'}
          name="current" type="password" autoComplete="current-password" required
        />
        <Field
          label="New password" name="next" type="password" autoComplete="new-password"
          minLength={10} hint="At least 10 characters." required
        />
        <Field
          label="Repeat new password" name="repeat" type="password" autoComplete="new-password"
          minLength={10} required
        />
        {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-300">{error}</p>}
        <button type="submit" disabled={busy} className="btn-gradient">Save password</button>
      </form>
    </Page>
  )
}
