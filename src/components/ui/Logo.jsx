// The Operix logo: an "O" with a finished-task tick breaking out of it.
// public/favicon.svg uses the same shape, so change both together.
export default function Logo({ className = '' }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 64 64" className="h-10 w-10 shrink-0" aria-hidden="true">
        <rect width="64" height="64" rx="15" className="fill-accent" />
        <g fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="stroke-accent-ink">
          <path d="M38.2 16.1A17 17 0 1 0 47.9 32.1" />
          <path d="M24 32l7.5 7.5L49 18" />
        </g>
      </svg>
      <span className="font-display text-xl font-bold">Operix</span>
    </div>
  )
}
