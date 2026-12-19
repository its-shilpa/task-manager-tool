import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLive } from '../../context/LiveProvider'
import { post } from '../../lib/api'
import { formatTime } from '../../utils/format'
import Icon from '../ui/Icon'

export default function NotificationBell() {
  const { badges, refreshBadges } = useLive()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  // Close with Escape or a click anywhere else
  useEffect(() => {
    if (!open) return
    const onKey = (event) => event.key === 'Escape' && setOpen(false)
    const onClick = (event) => !ref.current?.contains(event.target) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onClick)
    }
  }, [open])

  const markRead = () => post('/notifications/read').then(refreshBadges).catch(() => {})

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="btn-ghost relative h-10 w-10 p-0"
        aria-expanded={open}
        aria-label={`Notifications, ${badges.unread} unread`}
      >
        <Icon name="bell" />
        {badges.unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-rose-600 px-1 text-xs leading-5 font-bold text-white">
            {badges.unread > 99 ? '99+' : badges.unread}
          </span>
        )}
      </button>

      {open && (
        <div className="card fixed inset-x-4 top-16 z-30 max-h-[70vh] overflow-y-auto sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-bold">Notifications</h2>
            {badges.unread > 0 && (
              <button type="button" onClick={markRead} className="cursor-pointer text-sm font-semibold text-muted hover:text-fg">
                Mark all as read
              </button>
            )}
          </div>
          {badges.items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">Nothing new.</p>
          ) : (
            <ul className="divide-y divide-line">
              {badges.items.map((item) => (
                <li key={item.id}>
                  <Link to={item.link || '/'} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.unread ? 'bg-blue-500' : 'bg-transparent'}`} />
                    <span className="min-w-0 text-sm">
                      <span className={`block break-words ${item.unread ? 'font-semibold' : 'text-muted'}`}>{item.text}</span>
                      <span className="text-xs text-muted">{formatTime(item.createdAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
