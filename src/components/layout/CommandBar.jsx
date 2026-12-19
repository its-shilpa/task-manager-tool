import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { api } from '../../lib/api'
import { STATUS_META, TEAM_KINDS } from '../../utils/status'
import Icon from '../ui/Icon'

// Ctrl+K (or Cmd+K): jump to a page, team, person or task by typing.
export default function CommandBar({ links }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost h-10 px-3 text-muted" aria-label="Search">
        <Icon name="search" className="h-4 w-4" />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden rounded border border-line px-1.5 font-sans text-xs lg:inline">Ctrl K</kbd>
      </button>
      {open && <Palette links={links} onClose={() => setOpen(false)} />}
    </>
  )
}

function Palette({ links, onClose }) {
  const { isSuper, company, currentUser } = useAuth()
  const navigate = useNavigate()
  const dialog = useRef(null)
  const [text, setText] = useState('')
  const [places, setPlaces] = useState([]) // teams and people, loaded once
  const [tasks, setTasks] = useState([])
  const [selected, setSelected] = useState(0)

  const inCompany = !isSuper || Boolean(company)
  const term = text.trim().toLowerCase()

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    if (!inCompany) return
    let gone = false
    Promise.all([api('/teams'), isSuper ? { users: [] } : api('/users/directory')])
      .then(([{ teams }, { users }]) => {
        if (gone) return
        setPlaces([
          ...teams.map((team) => ({ to: `/teams/${team.id}`, label: team.name, note: TEAM_KINDS[team.kind].label, icon: 'layers' })),
          ...users
            .filter((user) => user.id !== currentUser.id)
            .map((user) => ({ to: `/chat/people/${user.id}`, label: user.name, note: 'Send a message', icon: 'chat' })),
        ])
      })
      .catch(() => {}) // pages can still be opened
    return () => {
      gone = true
    }
  }, [inCompany, isSuper, currentUser.id])

  useEffect(() => {
    setSelected(0)
    if (!inCompany || term.length < 2) {
      setTasks([])
      return
    }
    let gone = false
    const timer = setTimeout(() => {
      api(`/tasks?view=all&search=${encodeURIComponent(term)}`)
        .then((data) => {
          if (!gone) {
            setTasks(data.tasks.slice(0, 6).map((task) => ({
              to: `/tasks/${task.id}`, label: task.title, note: STATUS_META[task.status].label, icon: 'clipboard',
            })))
          }
        })
        .catch(() => {})
    }, 200)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [term, inCompany])

  const pages = links.map((link) => ({ ...link, note: 'Page' }))
  const results = term
    ? [...[...pages, ...places].filter((item) => item.label.toLowerCase().includes(term)).slice(0, 8), ...tasks]
    : pages

  const open = (item) => {
    onClose()
    navigate(item.to)
  }

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (results.length) setSelected((now) => (now + step + results.length) % results.length)
    } else if (event.key === 'Enter' && results[selected]) {
      event.preventDefault()
      open(results[selected])
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Search"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="card mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl overflow-hidden p-0 text-fg backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Icon name="search" className="h-5 w-5 text-accent" />
        <input
          autoFocus value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKeyDown}
          maxLength={100} placeholder="Find a page, team, person or task"
          role="combobox" aria-expanded="true" aria-controls="command-results" aria-label="Search"
          aria-activedescendant={results.length ? `command-${selected}` : undefined}
          className="h-14 w-full bg-transparent outline-none placeholder:text-muted"
        />
      </div>
      <ul id="command-results" role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-2">
        {results.map((item, index) => (
          <li
            key={item.to} id={`command-${index}`} role="option" aria-selected={index === selected}
            onPointerMove={() => setSelected(index)} onClick={() => open(item)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${index === selected ? 'bg-accent-soft' : ''}`}
          >
            <Icon name={item.icon} className="h-4 w-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate font-semibold">{item.label}</span>
            <span className="text-sm text-muted">{item.note}</span>
          </li>
        ))}
        {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nothing found.</li>}
      </ul>
    </dialog>
  )
}
