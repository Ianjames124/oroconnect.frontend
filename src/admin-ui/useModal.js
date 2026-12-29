import { useLayoutEffect, useRef } from 'react'

/** Opens a <dialog> while mounted, and gives focus back to what opened it. */
export function useModal(onClose) {
  const ref = useRef(null)
  const close = useRef(onClose)
  useLayoutEffect(() => { close.current = onClose }, [onClose])

  useLayoutEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    if (dialog.showModal) dialog.showModal()
    else dialog.setAttribute('open', '')
    // Escape asks the owner, who may refuse while something is being saved.
    const cancel = (event) => { event.preventDefault(); close.current?.() }
    // A press that starts and ends on the backdrop; selecting text and letting go outside does not count.
    let pressed = false
    const down = (event) => { pressed = event.target === dialog }
    const click = (event) => { if (pressed && event.target === dialog) close.current?.() }
    dialog.addEventListener('cancel', cancel)
    dialog.addEventListener('pointerdown', down)
    dialog.addEventListener('click', click)
    return () => {
      dialog.removeEventListener('cancel', cancel)
      dialog.removeEventListener('pointerdown', down)
      dialog.removeEventListener('click', click)
      if (dialog.open) dialog.close?.()
      if (opener?.isConnected) opener.focus()
    }
  }, [])
  return ref
}
