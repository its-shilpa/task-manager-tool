import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from './AuthProvider'

const LiveContext = createContext(null)
const NO_BADGES = { items: [], unread: 0, unreadMessages: 0 }

// Keeps one connection to the server open. The server says "a task changed",
// and the pages that show tasks load them again. Also holds the bell counters.
export default function LiveProvider({ children }) {
  const { currentUser, company, refreshUser } = useAuth()
  const listeners = useRef(new Set())
  const [badges, setBadges] = useState(NO_BADGES)
  const [connected, setConnected] = useState(false)

  const online = Boolean(currentUser) && !currentUser.mustChangePassword
  const userId = currentUser?.id
  const companyId = company?.id

  const subscribe = useCallback((listener) => {
    listeners.current.add(listener)
    return () => listeners.current.delete(listener)
  }, [])

  const refreshBadges = useCallback(() => {
    api('/notifications').then(setBadges).catch(() => {})
  }, [])

  useEffect(() => {
    if (!online) {
      setBadges(NO_BADGES)
      return
    }

    let source
    let retry
    let wasOpen = false
    const tell = (type) => listeners.current.forEach((listener) => listener(type))

    const connect = () => {
      source = new EventSource(`/api/live${companyId ? `?companyId=${companyId}` : ''}`)
      source.onopen = () => {
        setConnected(true)
        // After a break we may have missed something, so every page reloads its data.
        if (wasOpen) tell('reconnect')
        wasOpen = true
        refreshBadges()
      }
      source.onmessage = (event) => {
        const { type } = JSON.parse(event.data)
        if (type === 'team') refreshUser() // my own role in a team may have changed
        if (type === 'message' || type === 'notification') refreshBadges()
        tell(type)
      }
      source.onerror = () => {
        setConnected(false)
        // The browser reconnects by itself, except after an error answer.
        if (source.readyState === EventSource.CLOSED) {
          refreshUser()
          retry = setTimeout(connect, 10_000)
        }
      }
    }
    connect()

    return () => {
      setConnected(false)
      source.close()
      clearTimeout(retry)
    }
  }, [online, userId, companyId, refreshBadges, refreshUser])

  const value = useMemo(() => ({ badges, connected, refreshBadges, subscribe }), [badges, connected, refreshBadges, subscribe])

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}

export const useLive = () => useContext(LiveContext)
