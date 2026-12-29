/**
 * The frame of the sign-in, email code and password reset screens: Mayon at this hour on one side,
 * the form on the other. It carries .admin-shell itself, because no one is signed in yet.
 */
import '../tokens.css'
import '../admin.css'
import '../today/today.css'
import './door.css'
import { useEffect, useState } from 'react'
import { manilaNow } from '../format.js'
import seal from '../seal.png'
import MayonScene from '../today/MayonScene.jsx'
import { skyAt, toHour } from '../today/sky.js'
import { useTheme } from '../useTheme.js'

const hourNow = () => toHour(manilaNow().time)

/** `title` names the browser tab; the public pages get their own title back on leaving. */
export default function Door({ title, children }) {
  const { theme } = useTheme()
  const [hour, setHour] = useState(hourNow)
  useEffect(() => {
    const timer = setInterval(() => setHour(hourNow()), 60000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const before = document.title
    return () => { document.title = before }
  }, [])
  useEffect(() => { document.title = `${title} | OroConnect admin` }, [title])

  return (
    <div className="admin-shell adm-door" data-theme={theme}>
      <header className="adm-doorsky" data-night={skyAt(hour).lightText || undefined}>
        <MayonScene hour={hour} door />
        <div className="adm-doorsay">
          <img src={seal} alt="Barangay 34 Oro Site seal" width="104" height="104" />
          <div>
            <p className="adm-h1">OroConnect</p>
            <p>Admin portal of Barangay 34 Oro Site, Legazpi City, Albay</p>
          </div>
        </div>
      </header>
      <main className="adm-gate">{children}</main>
    </div>
  )
}
