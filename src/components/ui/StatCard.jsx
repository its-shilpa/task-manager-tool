import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { prefersReducedMotion } from '../../utils/motion'
import Icon from './Icon'

// A small label over a big serif number, in a soft tile.
//   tone: 'plain' (white card), 'soft' (lavender gradient) or 'hero' (indigo, white text)
//   alert: the number turns red when it is not zero
// The number counts up when it appears or changes.
export default function StatCard({ label, value, icon, alert = false, tone = 'plain', className = '' }) {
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

  const red = alert && value > 0
  const toneClass = { plain: 'card', soft: 'tile-soft', hero: 'tile-hero' }[tone]

  return (
    <div className={`${toneClass} flex min-h-32 flex-col justify-between gap-4 p-5 transition hover:brightness-[1.03] ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {icon && <Icon name={icon} className={`h-4 w-4 shrink-0 ${tone === 'hero' ? 'text-white/80' : red ? 'text-rose-600 dark:text-rose-300' : 'text-muted'}`} />}
      </div>
      <p className={`figure text-5xl ${red ? 'text-rose-600 dark:text-rose-300' : ''}`}>{display}</p>
    </div>
  )
}
