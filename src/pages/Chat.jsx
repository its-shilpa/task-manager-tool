import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import { useLive } from '../context/LiveProvider'
import useAction from '../hooks/useAction'
import useApi from '../hooks/useApi'
import { api, post } from '../lib/api'
import { formatTime } from '../utils/format'
import { TEAM_KINDS } from '../utils/status'
import Avatar from '../components/ui/Avatar'
import Icon from '../components/ui/Icon'
import { Loaded } from '../components/ui/Page'
import StatusBadge from '../components/ui/StatusBadge'

// /chat, /chat/teams/:id and /chat/people/:id
export default function Chat() {
  const { kind, id } = useParams()
  const { currentUser, isSuper } = useAuth()
  const navigate = useNavigate()
  const list = useApi('/chat', ['message', 'team'])
  const directory = useApi(isSuper ? null : '/users/directory')

  return (
    <div className="card flex h-[calc(100dvh-7rem)] overflow-hidden lg:h-[calc(100dvh-8rem)]">
      {/* Conversations. On a phone either the list or one chat is visible. */}
      <aside className={`w-full shrink-0 overflow-y-auto border-line md:block md:w-72 md:border-r ${id ? 'hidden' : ''}`}>
        <h1 className="gradient-text px-4 pt-4 text-2xl font-extrabold">Messages</h1>
        {!isSuper && (
          <div className="p-4 pb-0">
            <select
              value="" aria-label="Start a private chat" className="field py-2 text-sm"
              onChange={(event) => navigate(`/chat/people/${event.target.value}`)}
            >
              <option value="">Write to a person...</option>
              {directory.data?.users.filter((user) => user.id !== currentUser.id).map((user) => (
                <option key={user.id} value={user.id}>{user.name}{user.position && ` (${user.position})`}</option>
              ))}
            </select>
          </div>
        )}
        <Loaded from={list}>
          {({ teams, people }) => (
            <>
              <Conversations title="Teams" kind="teams" items={teams} empty="No teams yet." />
              {!isSuper && <Conversations title="Private" kind="people" items={people} empty="No private chats yet." />}
            </>
          )}
        </Loaded>
      </aside>

      <section className={`min-w-0 flex-1 ${id ? 'flex' : 'hidden md:flex'} flex-col`}>
        {id && (kind === 'teams' || kind === 'people')
          ? <Conversation key={`${kind}/${id}`} path={`/chat/${kind}/${id}`} kind={kind} id={id} />
          : <p className="m-auto p-6 text-center text-muted">Choose a conversation.</p>}
      </section>
    </div>
  )
}

function Conversations({ title, kind, items, empty }) {
  const { id: openId } = useParams()
  return (
    <nav aria-label={title} className="p-2">
      <h2 className="px-2 pt-3 pb-1 text-sm font-semibold text-muted">{title}</h2>
      {items.length === 0 && <p className="px-2 py-2 text-sm text-muted">{empty}</p>}
      {items.map((item) => (
        <Link
          key={item.id} to={`/chat/${kind}/${item.id}`} aria-current={item.id === openId ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-xl px-2 py-2.5 ${item.id === openId ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
        >
          <Avatar name={item.name} />
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm ${item.unread ? 'font-bold' : 'font-semibold'}`}>{item.name}</span>
            <span className="block truncate text-xs text-muted">{item.lastBody || 'No messages yet'}</span>
          </span>
          {item.unread > 0 && (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">{item.unread}</span>
          )}
        </Link>
      ))}
    </nav>
  )
}

function Conversation({ path, kind, id }) {
  const { currentUser } = useAuth()
  const { refreshBadges } = useLive()
  const latest = useApi(path, ['message', 'task'])
  const [older, setOlder] = useState({ messages: [], hasMore: null })
  const [replyTo, setReplyTo] = useState(null)
  const [text, setText] = useState('')
  const [busy, run] = useAction()
  const scroller = useRef(null)
  const atBottom = useRef(true)
  const input = useRef(null)

  // Older pages are kept. Newest messages come again with every live update.
  const recent = latest.data?.messages || []
  const known = new Map([...older.messages, ...recent].map((message) => [message.id, message]))
  const messages = [...known.values()].sort((a, b) => Number(a.id) - Number(b.id))
  const newestId = messages.at(-1)?.id
  const hasMore = older.hasMore ?? latest.data?.hasMore

  // Mark as read once the newest message is really on the screen
  useEffect(() => {
    if (!newestId) return
    const markRead = () => {
      if (document.visibilityState === 'visible') post(`${path}/read`).then(refreshBadges).catch(() => {})
    }
    markRead()
    document.addEventListener('visibilitychange', markRead)
    return () => document.removeEventListener('visibilitychange', markRead)
  }, [newestId, path, refreshBadges])

  // Follow new messages, unless the person has scrolled up to read old ones
  useLayoutEffect(() => {
    if (atBottom.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [newestId])

  const loadOlder = async () => {
    const box = scroller.current
    const fromBottom = box.scrollHeight - box.scrollTop
    // Keep what is on screen now: the newest page moves on while we read
    const page = await run(() => api(`${path}?before=${messages[0].id}`))
    if (!page) return
    setOlder({ messages: [...page.messages, ...messages], hasMore: page.hasMore })
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight - fromBottom
    })
  }

  const send = async (event) => {
    event?.preventDefault()
    if (!text.trim() || busy) return
    if (await run(() => post(path, { body: text, replyToId: replyTo?.id }))) {
      setText('')
      setReplyTo(null)
      atBottom.current = true
      latest.reload()
    }
  }

  if (!latest.data) return <div className="m-auto"><Loaded from={latest}>{() => null}</Loaded></div>
  const { title, subtitle, readOnly } = latest.data

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link to="/chat" className="btn-ghost h-9 w-9 p-0 md:hidden" aria-label="All conversations">
          <Icon name="arrowLeft" className="h-4 w-4" />
        </Link>
        <Avatar name={title} />
        <div className="min-w-0">
          <h2 className="truncate font-bold">
            {kind === 'teams' ? <Link to={`/teams/${id}`} className="hover:underline">{title}</Link> : title}
          </h2>
          <p className="truncate text-xs text-muted">{TEAM_KINDS[subtitle]?.label || subtitle}</p>
        </div>
      </header>

      <div
        ref={scroller}
        onScroll={({ currentTarget: box }) => {
          atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80
        }}
        className="flex-1 space-y-3 overflow-y-auto p-4"
      >
        {hasMore && (
          <button type="button" disabled={busy} onClick={loadOlder} className="btn-ghost mx-auto flex">Load older messages</button>
        )}
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted">No messages yet. Say hello.</p>}
        {messages.map((message) => (
          <Message
            key={message.id} message={message} own={message.senderId === currentUser.id}
            onReply={readOnly ? null : () => {
              setReplyTo(message)
              input.current?.focus()
            }}
          />
        ))}
      </div>

      {readOnly ? (
        <p className="border-t border-line p-4 text-center text-sm text-muted">This conversation is closed.</p>
      ) : (
        <form onSubmit={send} className="border-t border-line p-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <span className="truncate"><b>{replyTo.senderName}:</b> {replyTo.taskTitle || replyTo.body}</span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="cursor-pointer">
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={input} value={text} rows={1} maxLength={4000} aria-label="Message"
              placeholder="Write a message" className="field max-h-32 resize-none [field-sizing:content]"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                // Enter sends, Shift+Enter makes a new line
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  send()
                }
              }}
            />
            <button type="submit" disabled={busy || !text.trim()} className="btn-gradient h-11 shrink-0" aria-label="Send">
              <Icon name="send" className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}
    </>
  )
}

function Message({ message, own, onReply }) {
  return (
    <div className={`flex items-end gap-2 ${own ? 'flex-row-reverse' : ''}`}>
      <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${own ? 'bg-indigo-600 text-white' : 'bg-surface-2'}`}>
        {!own && <p className="mb-0.5 text-xs font-bold">{message.senderName}</p>}
        {message.replyId && (
          <p className={`mb-1.5 line-clamp-2 border-l-2 pl-2 text-xs ${own ? 'border-white/60 text-white/85' : 'border-indigo-500 text-muted'}`}>
            <b>{message.replyName}:</b> {message.replyBody}
          </p>
        )}
        <p className="break-words whitespace-pre-wrap">{message.body}</p>
        {message.taskId && (
          <Link to={`/tasks/${message.taskId}`} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-fg hover:border-indigo-400">
            <span className="min-w-0 font-semibold break-words">{message.taskTitle}</span>
            <StatusBadge status={message.taskStatus} />
          </Link>
        )}
        <p className={`mt-1 text-right text-[11px] ${own ? 'text-white/80' : 'text-muted'}`}>{formatTime(message.createdAt)}</p>
      </div>
      {onReply && (
        <button type="button" onClick={onReply} className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Reply to ${message.senderName}`}>
          <Icon name="reply" className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
