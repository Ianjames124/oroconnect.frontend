/** Side rail, bottom bar, page tabs and the "All pages" list. All four are built from sections.js. */
import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import seal from './seal.png'
import { Drawer } from './overlays.jsx'
import { ADMIN_SECTIONS, inTab, sectionCount, sectionOf } from './sections.js'

const STATUS = { ok: 'Server is working', down: 'Can’t reach the server', database: 'Database not answering', checking: 'Checking the server…' }
const DOCK = ['today', 'documents', 'appointments', 'complaints'].map((key) => ADMIN_SECTIONS.find((section) => section.key === key))

export function Rail({ pathname, counts, health }) {
  const current = sectionOf(pathname)
  return (
    <aside className="adm-rail">
      <Link to="/dashboard" className="adm-brand" aria-label="OroConnect, Barangay 34 Oro Site. Go to Today">
        <img src={seal} alt="" width="44" height="44" />
        <span>OroConnect<small>Barangay 34 Oro Site</small></span>
      </Link>
      <nav className="adm-nav" aria-label="Main">
        {ADMIN_SECTIONS.map((section) => {
          const count = sectionCount(section, counts)
          return (
            <Link key={section.key} to={section.tabs[0].to} className="adm-link" title={section.label}
              aria-label={count ? `${section.label}, ${count} waiting` : section.label} aria-current={section === current ? 'page' : undefined}>
              <Icon name={section.icon} />
              <span className="adm-lb">{section.label}</span>
              {count ? <span className="adm-count">{count.toLocaleString()}</span> : null}
            </Link>
          )
        })}
      </nav>
      <div className="adm-railfoot">
        <p className="adm-status"><span className="adm-dot" data-state={health} aria-hidden="true" />{STATUS[health]}</p>
        <p>Tuloy sa mas maunlad na bukas.</p>
      </div>
    </aside>
  )
}

export function Dock({ pathname, onMore }) {
  const current = sectionOf(pathname)
  return (
    <nav className="adm-dock" aria-label="Quick navigation">
      {DOCK.map((section) => (
        <Link key={section.key} to={section.tabs[0].to} aria-current={section === current ? 'page' : undefined}>
          <Icon name={section.icon} />{section.short ?? section.label}
        </Link>
      ))}
      <button type="button" aria-haspopup="dialog" aria-current={current && !DOCK.includes(current) ? 'true' : undefined} onClick={onMore}><Icon name="more" />More</button>
    </nav>
  )
}

export function SectionTabs({ pathname, counts }) {
  const row = useRef(null)
  const section = sectionOf(pathname)
  const numbers = section?.tabs.map((tab) => counts[tab.count] || '').join()
  // On a phone the row scrolls sideways; keep the open tab in view, also once the numbers arrive and widen the row.
  useLayoutEffect(() => {
    const tab = row.current?.querySelector('[aria-current]')
    if (tab) row.current.scrollLeft = tab.offsetLeft - row.current.offsetLeft - 60
  }, [pathname, numbers])
  if (!section || section.tabs.length < 2) return null
  return (
    <nav ref={row} className="adm-tabs adm-scroll" aria-label={section.label}>
      {section.tabs.map((tab) => (
        <Link key={tab.to} to={tab.to} className="adm-tab" aria-current={inTab(tab, pathname) ? 'page' : undefined}>
          {tab.label}{counts[tab.count] ? <em>{counts[tab.count].toLocaleString()}</em> : null}
        </Link>
      ))}
    </nav>
  )
}

export function MoreSheet({ pathname, onClose }) {
  return (
    <Drawer title="All pages" onClose={onClose}>
      {ADMIN_SECTIONS.map((section) => (
        <section key={section.key}>
          <h3 className="adm-h3">{section.label}</h3>
          <div className="adm-sheet">
            {section.tabs.map((tab) => (
              <Link key={tab.to} to={tab.to} onClick={onClose} aria-current={inTab(tab, pathname) ? 'page' : undefined}><Icon name={section.icon} />{tab.label}</Link>
            ))}
          </div>
        </section>
      ))}
    </Drawer>
  )
}
