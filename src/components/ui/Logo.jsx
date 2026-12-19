import Icon from './Icon'

export default function Logo({ className = '' }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink">
        <Icon name="check" className="h-5 w-5" />
      </span>
      <span className="font-display text-xl font-bold">TaskFlow</span>
    </div>
  )
}
