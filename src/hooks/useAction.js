import { useCallback, useState } from 'react'
import { useToast } from '../context/ToastContext'

// Runs something that changes data: blocks double clicks and shows the result.
//   const [busy, run] = useAction()
//   run(() => post('/teams', form), 'Team created')
// Returns the answer of the server, or null when it failed.
export default function useAction() {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  const run = useCallback(async (action, message) => {
    setBusy(true)
    try {
      const result = await action()
      if (message) toast(message)
      return result ?? true
    } catch (error) {
      toast(error.message, 'error')
      return null
    } finally {
      setBusy(false)
    }
  }, [toast])

  return [busy, run]
}
