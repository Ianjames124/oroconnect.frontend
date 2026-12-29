import { useCallback, useEffect, useState } from 'react'
import api from '../api/axios.js'
import { usePolling } from './polling.js'

/** Asks the server whether it and its database answer. 'checking' | 'ok' | 'database' (the server answers, its database does not) | 'down' */
export function useHealth() {
  const [state, setState] = useState('checking')
  const check = useCallback(async (signal) => {
    try {
      const { data } = await api.get('/health', { signal, skipAuthRedirect: true })
      if (!signal?.aborted) setState(data?.ok === true ? 'ok' : 'database')
    } catch (error) {
      if (!signal?.aborted) setState(error?.response?.data?.ok === false ? 'database' : 'down')
    }
  }, [])
  usePolling(check, 120000)

  useEffect(() => {
    const online = () => { void check() }
    const offline = () => setState('down')
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [check])

  const retry = useCallback(() => { setState('checking'); return check() }, [check])
  return { state, retry }
}
