import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { useLive } from '../../context/LiveProvider'
import useAction from '../../hooks/useAction'
import { roleLabel } from '../../utils/status'
import Avatar from '../ui/Avatar'
import Icon from '../ui/Icon'
import Logo from '../ui/Logo'
import ThemeToggle from '../ui/ThemeToggle'
import CommandBar from './CommandBar'
import NotificationBell from './NotificationBell'

// Sidebar links for each role. Add a link here when you add a new page.
function linksFor({ currentUser, isSuper, isAdmin, company }) {
  if (currentUser.mustChangePassword) return []
  return [
    isSuper && { to: '/companies', label: 'All companies', icon: 'building' },
    ...(isSuper && !company
      ? []
      : [
          { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
          { to: '/tasks', label: 'Tasks', icon: 'list' },
          { to: '/teams', label: isAdmin ? 'Teams' : 'My teams', icon: 'layers' },
          isAdmin && { to: '/people', label: 'People', icon: 'users' },
          { to: '/chat', label: 'Messages', icon: 'chat', badge: true },
        ]),
  ].filter(Boolean)
}

// Shared shell: sidebar on large screens, slide-in menu on phones and tablets.
export default function DashboardLayout() {
  const auth = useAuth()
  const { currentUser, company, openCompany, logout } = auth
  const { badges, connected } = useLive()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, run] = useAction()

  // Close the menu with the Escape key and stop the page behind it from scrolling
  useEffect(() => {
    if (!menuOpen) return

    const onKey = (event) => event.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  const leaveCompany = () => {
    navigate('/companies')
    openCompany(null)
  }

  return (
    <div className="min-h-screen lg:pl-64">
      {/* Dark overlay behind the mobile menu */}
      <div
        onClick={closeMenu}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-black/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          menuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface p-4 transition-[transform,visibility] duration-300 lg:visible lg:translate-x-0 ${
          menuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-2 py-2">
          <Logo />
          <button type="button" onClick={closeMenu} className="btn-ghost h-9 w-9 p-0 lg:hidden" aria-label="Close menu">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <nav className="mt-8 flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Main">
          {linksFor(auth).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={closeMenu}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-accent-soft text-fg shadow-[inset_3px_0_0_var(--accent)]'
                    : 'text-muted hover:bg-surface-2 hover:text-fg'
                }`
              }
            >
              <Icon name={link.icon} />
              {link.label}
              {link.badge && badges.unreadMessages > 0 && (
                <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                  {badges.unreadMessages > 99 ? '99+' : badges.unreadMessages}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="rounded-xl border border-line bg-surface-2 p-3">
          <Link to="/account" onClick={closeMenu} className="flex items-center gap-3" title="My account">
            <Avatar name={currentUser.name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{currentUser.name}</p>
              <p className="truncate text-xs text-muted">{roleLabel(currentUser)}</p>
            </div>
          </Link>
          <button type="button" disabled={busy} onClick={() => run(logout)} className="btn-ghost mt-3 w-full">
            <Icon name="logout" className="h-4 w-4" />
            Log out
          </button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-app/80 px-4 backdrop-blur sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="btn-ghost h-10 w-10 shrink-0 p-0 lg:hidden"
            aria-label="Open menu"
          >
            <Icon name="menu" />
          </button>
          <p className="truncate font-bold">{company?.name || currentUser.companyName || 'TaskFlow platform'}</p>
          {company && (
            <button type="button" onClick={leaveCompany} className="btn-ghost shrink-0 px-3 py-1.5 text-xs">
              Close company
            </button>
          )}
        </div>

        <div className="flex shrink-0 gap-2">
          {!currentUser.mustChangePassword && (
            <>
              <span
                role="status"
                className="hidden items-center gap-2 px-2 text-xs font-semibold text-muted md:flex"
                title={connected ? 'Changes appear without reloading' : 'Trying to reconnect'}
              >
                <span className={`h-2 w-2 rounded-full ${connected ? 'pulse bg-emerald-500 text-emerald-500' : 'bg-amber-500'}`} />
                {connected ? 'Live' : 'Connecting'}
              </span>
              <CommandBar links={linksFor(auth)} />
              <NotificationBell />
            </>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* A new key per company, so nothing of the previous one stays on screen */}
        <Outlet key={company?.id} />
      </main>
    </div>
  )
}
