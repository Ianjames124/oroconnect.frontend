import { useCallback, useEffect, useRef, useState } from 'react'

const TOAST_MS = 6500

/** One message at a time. `toast('Moved to In progress', { undo })`; it stays while pointed at or focused. */
export function useToast() {
  const [item, setItem] = useState(null)
  const [held, setHeld] = useState(false)
  const counter = useRef(0)
  const toast = useCallback((message, { undo, problem = false } = {}) => {
    counter.current += 1
    setHeld(false)
    setItem({ id: counter.current, message, undo, problem })
  }, [])

  useEffect(() => {
    if (!item || held) return undefined
    const timer = setTimeout(() => setItem(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [item, held])

  return { toast, view: { item, setHeld, dismiss: () => setItem(null) } }
}
