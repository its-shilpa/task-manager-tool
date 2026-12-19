import { useEffect, useId, useRef, useState } from 'react'
import Icon from './Icon'

// Label + input. Use as="select" or as="textarea" for the other kinds.
export function Field({ label, hint, as: Input = 'input', className = '', ...props }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <Input id={id} className="field" aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  )
}

// Popup window. The browser's <dialog> handles the Escape key and keyboard focus.
export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="card m-auto w-[calc(100%-2rem)] max-w-lg p-6 text-fg backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-xl font-bold">{title}</h2>
        <button type="button" onClick={onClose} className="btn-ghost h-9 w-9 p-0" aria-label="Close">
          <Icon name="x" className="h-4 w-4" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

// Popup with a form. onSubmit gets the field values by name and may return a promise.
export function FormModal({ title, submitLabel, busy, onClose, onSubmit, children }) {
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit(Object.fromEntries(new FormData(event.currentTarget)))
        }}
        className="space-y-4"
      >
        {children}
        <div className="flex justify-end gap-3 border-t border-line pt-5">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-gradient">{submitLabel}</button>
        </div>
      </form>
    </Modal>
  )
}

// A new account's password. It is shown exactly once: the server keeps only a hash.
export function PasswordModal({ account, onClose }) {
  const [copied, setCopied] = useState(false)
  const details = `${window.location.origin}\nEmail: ${account.user.email}\nTemporary password: ${account.temporaryPassword}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(details)
      setCopied(true)
    } catch {
      setCopied(false) // clipboard blocked: the text can still be selected by hand
    }
  }

  return (
    <Modal title={`Login for ${account.user.name}`} onClose={onClose}>
      <p className="text-sm text-muted">
        Send these details to {account.user.name}. The password is shown only once and must be
        changed at the first login.
      </p>
      <pre className="mt-4 rounded-xl bg-surface-2 p-4 text-sm break-all whitespace-pre-wrap select-all">{details}</pre>
      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={copy} className="btn-ghost">{copied ? 'Copied' : 'Copy'}</button>
        <button type="button" onClick={onClose} className="btn-gradient">Done</button>
      </div>
    </Modal>
  )
}
