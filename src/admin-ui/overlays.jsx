/** Dialog, side drawer, confirmation and toast. Dialogs use the browser's own <dialog>, which traps focus. */
import { useId, useLayoutEffect, useRef } from 'react'
import { Button, IconButton } from './parts.jsx'
import { useModal } from './useModal.js'

function Sheet({ kind, title, onClose, footer, busy = false, children }) {
  const titleId = useId()
  const ref = useModal(busy ? undefined : onClose)
  return (
    <dialog ref={ref} className={`adm-dlg ${kind}`} aria-labelledby={titleId}>
      <div className="adm-dh"><h2 id={titleId} className="adm-h2">{title}</h2><IconButton icon="x" label="Close" disabled={busy} onClick={onClose} /></div>
      <div className="adm-db">{children}</div>
      {footer ? <div className="adm-df">{footer}</div> : null}
    </dialog>
  )
}

/** Render these only while they are open: {open && <Dialog …>} */
export const Dialog = ({ wide = false, ...props }) => <Sheet kind={wide ? 'adm-modal adm-modal-wide' : 'adm-modal'} {...props} />
export const Drawer = (props) => <Sheet kind="adm-drawer" {...props} />

/** Asks first. Used for anything that emails a resident or cannot be undone. */
export function ConfirmDialog({ title, children, confirm, danger = false, busy = false, onConfirm, onClose }) {
  return (
    <Dialog title={title} onClose={onClose} busy={busy} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirm}</Button>
      </>
    )}>
      <div>{children}</div>
    </Dialog>
  )
}

export function Toast({ item, setHeld, dismiss }) {
  const ref = useRef(null)
  // The top layer keeps it above an open dialog's backdrop where the browser supports that.
  useLayoutEffect(() => {
    if (!item) return
    try { ref.current?.showPopover?.() } catch { /* already shown */ }
  }, [item])
  if (!item) return null
  return (
    <div ref={ref} key={item.id} popover="manual" className="adm-toast" role={item.problem ? 'alert' : 'status'}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <span>{item.message}</span>
      {item.undo ? <button type="button" onClick={() => { dismiss(); item.undo() }}>Undo</button> : <button type="button" onClick={dismiss}>Close</button>}
    </div>
  )
}
