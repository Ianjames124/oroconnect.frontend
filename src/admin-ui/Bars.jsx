/** Counts beside each other as bars. The number is always written, so the bar is only a picture of it. */
import './chart.css'

/** `items`: [[label, count], …] */
export default function Bars({ items, colour }) {
  const most = Math.max(1, ...items.map(([, count]) => count))
  return (
    <ul className="adm-bars">
      {items.map(([label, count]) => (
        <li key={label}><span>{label}</span><i className="adm-barfill" aria-hidden="true" style={{ width: `${(count / most) * 100}%`, background: colour }} /><b>{count.toLocaleString()}</b></li>
      ))}
    </ul>
  )
}
