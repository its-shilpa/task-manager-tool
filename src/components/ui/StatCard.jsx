import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { prefersReducedMotion } from '../../utils/motion'
import Icon from './Icon'

// A number with a label. alert turns it red when the number is not zero.
// The number counts up when it appears or changes.
export default function StatCard({ label, value, icon, alert = false, className = '' }) {
  const shown = useRef(0)
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (prefersReducedMotion()) {
      shown.current = value
      setDisplay(value)
      return
    }

    const counter = { n: shown.current }
    const tween = gsap.to(counter, {
      n: value,
      duration: 0.9,
      ease: 'power2.out',
      onUpdate: () => {
        shown.current = counter.n
        setDisplay(Math.round(counter.n))
      },
    })
    return () => tween.kill()
  }, [value])

  return (
    <div className={`card flex items-center gap-4 p-4 sm:p-5 ${className}`}>
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
          alert && value > 0 ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300' : 'bg-accent-soft text-accent'
        }`}
      >
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold leading-none">{display}</p>
        <p className="mt-1.5 truncate text-sm text-muted">{label}</p>
      </div>
    </div>
  )
}
