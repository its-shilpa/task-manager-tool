import { initials } from '../../utils/format'

export default function Avatar({ name, className = 'h-9 w-9 text-sm' }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-accent-soft font-bold text-accent ${className}`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}
