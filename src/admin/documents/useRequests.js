import { useCallback, useState } from 'react'
import { useSource } from '../../admin-ui/useSource.js'
import { loadRequests, STEP } from './requestData.js'

/** The requests, refreshed quietly; `older()` loads further back in time. */
export function useRequests() {
  const [limit, setLimit] = useState(STEP)
  const load = useCallback((signal) => loadRequests(limit, signal), [limit])
  const source = useSource(load)
  return { ...source, older: () => setLimit((value) => value + STEP) }
}
