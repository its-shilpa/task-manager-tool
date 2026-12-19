import { useCallback, useEffect, useRef, useState } from 'react'
import { useLive } from '../context/LiveProvider'
import { api } from '../lib/api'

const base = (path) => path?.split('?')[0]

// Load data for a page and keep it fresh.
//   const { data, error, reload } = useApi('/tasks?view=mine', ['task'])
// The second argument lists the live events that should reload the data.
// With path = null nothing is loaded.
export default function useApi(path, events = []) {
  const { subscribe } = useLive()
  const [state, setState] = useState({ path: null, data: null, error: null })
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latest.current
    if (!path) return
    try {
      const data = await api(path)
      if (request === latest.current) setState({ path, data, error: null })
    } catch (error) {
      if (request === latest.current) setState({ path, data: null, error })
    }
  }, [path])

  useEffect(() => {
    reload()
    return () => {
      latest.current++ // ignore answers that arrive after leaving the page
    }
  }, [reload])

  const eventKey = events.join()
  useEffect(() => {
    let timer
    const unsubscribe = subscribe((type) => {
      if (type !== 'reconnect' && !eventKey.split(',').includes(type)) return
      // One action can send several events. Reload once.
      clearTimeout(timer)
      timer = setTimeout(reload, 120)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [subscribe, reload, eventKey])

  // When only a filter changed, keep showing the old list until the new one is here.
  const usable = path && base(state.path) === base(path)
  return { data: usable ? state.data : null, error: usable ? state.error : null, reload }
}
