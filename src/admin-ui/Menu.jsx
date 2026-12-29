import { useEffect, useId, useRef, useState } from 'react'

/** A button that opens a small panel. Closes on Escape, a press outside, or when an item is used. */
export default function Menu({ label, className, trigger, children }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const button = useRef(null)
  const panel = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    panel.current?.querySelector('button, a')?.focus()
    const outside = (event) => { if (!root.current?.contains(event.target)) setOpen(false) }
    const escape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const arrows = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = [...panel.current.querySelectorAll('button:not(:disabled), a')]
    if (!items.length) return
    event.preventDefault()
    const index = items.indexOf(document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next].focus()
  }

  // Tabbing out closes it, so it never stays open behind the keyboard.
  const left = (event) => {
    if (event.relatedTarget && !root.current.contains(event.relatedTarget)) setOpen(false)
  }

  return (
    <div ref={root} className="adm-pw" onBlur={left}>
      <button ref={button} type="button" className={className} aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{trigger}</button>
      {open ? <div ref={panel} id={id} className="adm-menu" role="group" aria-label={label} onKeyDown={arrows}>{children(() => setOpen(false))}</div> : null}
    </div>
  )
}
