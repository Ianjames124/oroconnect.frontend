import { useEffect, useState } from 'react'

const KEY = 'oroconnect_admin_theme'
export const THEMES = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'device', label: 'Device', icon: 'device' },
]

function saved() {
  try {
    const value = window.localStorage.getItem(KEY)
    return THEMES.some((theme) => theme.value === value) ? value : 'device'
  } catch {
    return 'device'
  }
}

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)')

/** The chosen theme, and the one to show now. Kept on this device only. */
export function useTheme() {
  const [choice, setChoice] = useState(saved)
  const [deviceDark, setDeviceDark] = useState(() => Boolean(darkQuery()?.matches))

  useEffect(() => {
    const query = darkQuery()
    if (!query) return undefined
    const change = (event) => setDeviceDark(event.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  const choose = (value) => {
    setChoice(value)
    try { window.localStorage.setItem(KEY, value) } catch { /* private browsing: applies until reload */ }
  }
  return { choice, choose, theme: choice === 'device' ? (deviceDark ? 'dark' : 'light') : choice }
}
