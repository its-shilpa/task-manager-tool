import { Link } from 'react-router-dom'
import useReveal from '../../hooks/useReveal'
import EmptyState from './EmptyState'
import Icon from './Icon'

// Frame of every page: heading, buttons on the right, content.
export default function Page({ title, subtitle, actions, back, children }) {
  const scope = useReveal()

  return (
    <div ref={scope}>
      {back && (
        <Link to={back.to} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg">
          <Icon name="arrowLeft" className="h-4 w-4" />
          {back.label}
        </Link>
      )}
      <div data-reveal className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="gradient-text text-3xl font-extrabold tracking-tight break-words sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-xl text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      <div data-reveal>{children}</div>
    </div>
  )
}

// Shows a loading or error message until the data of useApi() is here.
export function Loaded({ from, children }) {
  if (from.error) {
    return (
      <EmptyState icon="alert" title="This could not be loaded" text={from.error.message}>
        <button type="button" onClick={from.reload} className="btn-ghost">Try again</button>
      </EmptyState>
    )
  }
  if (!from.data) return <p role="status" className="py-16 text-center text-muted">Loading...</p>
  return children(from.data)
}
