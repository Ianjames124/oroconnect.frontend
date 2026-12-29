/** Pieces of the sign-in screens. */
import { useId, useState } from 'react'
import { Field, IconButton } from '../parts.jsx'

export function DoorTitle({ title, children }) {
  return <div><h1 className="adm-h1">{title}</h1><p className="adm-mut">{children}</p></div>
}

export function PasswordField({ label, help, ...input }) {
  const [shown, setShown] = useState(false)
  return (
    <Field label={label} help={help}>
      {(props) => (
        <span className="adm-pwd">
          <input {...props} {...input} type={shown ? 'text' : 'password'} />
          <IconButton icon={shown ? 'eyeoff' : 'eye'} label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} disabled={input.disabled} onClick={() => setShown(!shown)} />
        </span>
      )}
    </Field>
  )
}

const toEnd = ({ currentTarget: input }) => { if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) input.setSelectionRange(input.value.length, input.value.length) }

/** Six boxes that show one ordinary field, so pasting and the phone's "use this code" keep working. */
export function CodeField({ label, value, onChange, disabled, wrong }) {
  const id = useId()
  return (
    <div className="adm-digits" data-wrong={wrong || undefined}>
      <label htmlFor={id} className="adm-sr">{label}</label>
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <span key={index} aria-hidden="true" data-on={value[index] ? '' : undefined} data-next={index === Math.min(value.length, 5) ? '' : undefined}>{value[index]}</span>
      ))}
      <input id={id} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus
        aria-invalid={wrong || undefined} disabled={disabled} value={value} onSelect={toEnd}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))} />
    </div>
  )
}
