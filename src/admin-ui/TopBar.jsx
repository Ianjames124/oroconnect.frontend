import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'
import { useAuth } from '../context/useAuth.jsx'
import AlertBell from './AlertBell.jsx'
import Icon from './Icon.jsx'
import Menu from './Menu.jsx'
import { Segmented } from './parts.jsx'
import seal from './seal.png'
import { ADMIN_ACTIONS } from './sections.js'
import { THEMES } from './useTheme.js'

export default function TopBar({ themeChoice, onTheme, onSearch, onIntent }) {
  const navigate = useNavigate()
  const { user, clearAuthenticatedUser } = useAuth()
  const [leaving, setLeaving] = useState(false)
  const name = user?.name || 'Admin'
  const role = user?.role === 'admin' ? 'System administrator' : user?.role || 'Administrator'

  const logout = async () => {
    setLeaving(true)
    try {
      await api.post('/logout')
    } catch {
      // Same as before: this browser returns to sign-in even if the server did not answer.
    } finally {
      clearAuthenticatedUser()
      navigate('/login', { replace: true })
    }
  }

  return (
    <header className="adm-top">
      <Link to="/dashboard" className="adm-logo" aria-label="OroConnect. Go to Today"><img src={seal} alt="" width="42" height="42" /></Link>
      <button type="button" className="adm-find" aria-haspopup="dialog" onClick={onSearch}>
        <Icon name="search" /><span>Search residents, requests, pages</span><kbd className="adm-kbd">Ctrl K</kbd>
      </button>
      <span className="adm-sp" />
      <Menu label="New" className="adm-btn adm-newb" trigger={<><Icon name="plus" /><span>New</span></>}>
        {(close) => ADMIN_ACTIONS.map((action) => (
          <button key={action.label} type="button" className="adm-mi" onClick={() => { close(); onIntent(action.to, action.intent) }}><Icon name={action.icon} />{action.label}</button>
        ))}
      </Menu>
      {user?.role === 'admin' ? <AlertBell key={user.id} /> : null}
      <Menu label={`${name}, account`} className="adm-me" trigger={<span className="adm-ava" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>}>
        {() => (
          <>
            <div className="adm-menuhead"><b>{name}</b><div className="adm-mut adm-sm">{role}</div></div>
            <div className="adm-menugroup"><Segmented label="Theme" value={themeChoice} onChange={onTheme} options={THEMES.map(({ value, label }) => ({ value, label }))} /></div>
            <button type="button" className="adm-mi" disabled={leaving} onClick={logout}><Icon name="out" />{leaving ? 'Signing out…' : 'Sign out'}</button>
          </>
        )}
      </Menu>
    </header>
  )
}
