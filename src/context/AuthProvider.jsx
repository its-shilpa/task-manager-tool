import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, post, readCompany, saveCompany, setSessionEndHandler } from '../lib/api'

const AuthContext = createContext(null)
const KEEP_ALIVE_MS = 4 * 60 * 1000

// Who is logged in. The login itself is an httpOnly cookie that JavaScript
// cannot read, so we always ask the server.
export default function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | offline
  const [company, setCompany] = useState(readCompany)

  const openCompany = useCallback((next) => {
    saveCompany(next)
    setCompany(next)
  }, [])

  const endSession = useCallback(() => {
    setCurrentUser(null)
    openCompany(null)
  }, [openCompany])

  const refreshUser = useCallback(async () => {
    try {
      setCurrentUser((await api('/auth/me')).user)
      setStatus('ready')
    } catch (error) {
      // 401 means "not logged in". Anything else on the first load: server not reachable.
      setStatus((now) => (error.status === 401 || now === 'ready' ? 'ready' : 'offline'))
    }
  }, [])

  useEffect(() => {
    setSessionEndHandler(endSession)
    refreshUser()
  }, [endSession, refreshUser])

  // While the app is open, keep the 15-minute login alive (12 hours at most).
  const userId = currentUser?.id
  useEffect(() => {
    if (!userId) return
    const timer = setInterval(refreshUser, KEEP_ALIVE_MS)
    return () => clearInterval(timer)
  }, [userId, refreshUser])

  const login = useCallback(async (email, password) => {
    const { user } = await post('/auth/login', { email, password })
    openCompany(null)
    setCurrentUser(user)
  }, [openCompany])

  const logout = useCallback(async () => {
    await post('/auth/logout')
    endSession()
  }, [endSession])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const { user } = await post('/auth/change-password', { currentPassword, newPassword })
    setCurrentUser(user)
  }, [])

  const value = useMemo(() => {
    const isSuper = currentUser?.role === 'super_admin'
    return {
      currentUser,
      status,
      isSuper,
      isAdmin: isSuper || currentUser?.role === 'company_admin',
      company: isSuper ? company : null,
      openCompany,
      refreshUser,
      login,
      logout,
      changePassword,
    }
  }, [currentUser, status, company, openCompany, refreshUser, login, logout, changePassword])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
