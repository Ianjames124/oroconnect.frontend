import { useEffect, useState } from 'react'
import { manilaNow } from '../admin-ui/format.js'
import { toHour } from '../admin-ui/today/sky.js'

const now = () => toHour(manilaNow().time)

/** The hour in Manila as a number (13.5 is 1:30 PM), kept up to date while the page is open. */
export function usePublicHour() {
  const [hour, setHour] = useState(now)
  useEffect(() => {
    const timer = setInterval(() => setHour(now()), 60000)
    return () => clearInterval(timer)
  }, [])
  return hour
}
