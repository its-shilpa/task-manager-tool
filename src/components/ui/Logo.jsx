// The Operix logo: an "O" with a finished-task tick breaking out of it,
// next to a wide-spaced wordmark. public/favicon.svg uses the same mark.
export default function Logo({ className = '' }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 64 64" className="h-9 w-9 shrink-0 rounded-[30%] [background:var(--gradient)]" aria-hidden="true">
        <g fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="stroke-[var(--gradient-ink)]">
          <path d="M38.2 16.1A17 17 0 1 0 47.9 32.1" />
          <path d="M24 32l7.5 7.5L49 18" />
        </g>
      </svg>
      <span className="text-lg font-semibold tracking-[0.2em] text-accent uppercase">Operix</span>
    </div>
  )
}
