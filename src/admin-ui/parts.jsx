/** Small building blocks of the admin pages. Look: admin.css. */
import { useId } from 'react'
import Icon from './Icon.jsx'
import { initials, nameColour } from './format.js'

const cx = (...names) => names.filter(Boolean).join(' ')
const VARIANT = { primary: '', soft: 'adm-btn-soft', line: 'adm-btn-line', danger: 'adm-btn-danger', gold: 'adm-btn-gold' }

export function Button({ variant = 'primary', small = false, icon, busy = false, disabled, className, children, ...rest }) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined}
      className={cx('adm-btn', VARIANT[variant], small && 'adm-btn-s', className)}>
      {busy ? <span className="adm-spin" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, ...rest }) {
  return <button type="button" className="adm-ib" aria-label={label} title={label} {...rest}><Icon name={icon} /></button>
}

/** Label, help and error for one control: <Field label="Purpose">{(props) => <input {...props} />}</Field> */
export function Field({ label, help, error, children }) {
  const id = useId()
  const described = [help && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ') || undefined
  return (
    <div className="adm-f">
      <label htmlFor={id}>{label}</label>
      {children({ id, className: 'adm-in', 'aria-describedby': described, 'aria-invalid': error ? true : undefined })}
      {help ? <small id={`${id}-h`}>{help}</small> : null}
      {error ? <small id={`${id}-e`} className="adm-err" role="alert">{error}</small> : null}
    </div>
  )
}

/** A filter without a visible label. `options`: [[value, text], …] */
export function Select({ label, value, onChange, options }) {
  return (
    <select className="adm-in" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  )
}

export function SearchBox({ label, value, onChange }) {
  return (
    <label className="adm-q">
      <Icon name="search" />
      <input type="search" className="adm-in" aria-label={label} placeholder={label} maxLength={120} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

/** One choice out of a few. `options`: [{ value, label, count, icon }] */
export function Chips({ label, value, onChange, options }) {
  return (
    <div className="adm-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="adm-chip" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}{option.count == null ? null : <> <b>{option.count}</b></>}
        </button>
      ))}
    </div>
  )
}

export function Segmented({ label, value, onChange, options }) {
  return (
    <div className="adm-seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.icon ? <Icon name={option.icon} /> : null}{option.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({ label, checked, onChange, disabled }) {
  return <button type="button" role="switch" className="adm-switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} />
}

/** tone: w (waiting), a (active), k (done), x (problem) or none. The words carry the meaning, not the colour. */
export function Pill({ tone, icon, children }) {
  return <span className={cx('adm-pill', tone && `adm-tone-${tone}`)}>{icon ? <Icon name={icon} /> : null}{children}</span>
}

export function Avatar({ name, large = false }) {
  return <span className={cx('adm-ava', large && 'adm-ava-lg')} style={{ background: nameColour(name) }} aria-hidden="true">{initials(name)}</span>
}

export function Person({ name, detail }) {
  return <span className="adm-who"><Avatar name={name} /><span>{name}{detail ? <small>{detail}</small> : null}</span></span>
}

/** tone: a (information), w (warning), x (problem) */
export function Note({ tone = 'a', icon = 'info', action, className, children, ...rest }) {
  return (
    <div className={cx('adm-note', tone !== 'a' && `adm-note-${tone}`, className)} {...rest}>
      <Icon name={icon} /><div className="adm-note-body">{children}</div>{action}
    </div>
  )
}

/** `items`: [[number, label], …]; an unknown number shows as a dash, never as zero. */
export function Stats({ items }) {
  return (
    <dl className="adm-stats">
      {items.map(([value, label]) => <div key={label}><dt>{label}</dt><dd className="adm-num">{value ?? '–'}</dd></div>)}
    </dl>
  )
}

export function PageHead({ title, children, actions }) {
  return (
    <div className="adm-head">
      <div><h1 className="adm-h1">{title}</h1>{children ? <p>{children}</p> : null}</div>
      {actions ? <div className="adm-row">{actions}</div> : null}
    </div>
  )
}
