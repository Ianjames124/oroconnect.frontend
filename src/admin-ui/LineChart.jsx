/**
 * Counts per day as lines. Pointer or arrow keys read one day at a time; the same numbers are in a table.
 * `series`: [{ name, colour, values }], one value per day in `days` ("2026-12-22").
 */
import './chart.css'
import { useLayoutEffect, useRef, useState } from 'react'
import { shortDate } from './format.js'

const HEIGHT = 240
const LEFT = 30
const RIGHT = 10

const weekday = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

function scale(values) {
  const most = Math.max(4, ...values)
  const rough = most / 4
  const unit = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= rough)
  return { step, top: Math.ceil(most / step) * step }
}

export default function LineChart({ what, days, series, today, busy = false }) {
  const box = useRef(null)
  const [width, setWidth] = useState(600)
  const [hidden, setHidden] = useState([])
  const [at, setAt] = useState(null)

  useLayoutEffect(() => {
    const measure = () => { if (box.current.clientWidth) setWidth(box.current.clientWidth) }
    measure()
    if (!window.ResizeObserver) return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  const shown = series.filter((line) => !hidden.includes(line.name))
  const last = days.length - 1
  const { step, top } = scale(shown.flatMap((line) => line.values))
  const x = (index) => LEFT + (index * (width - LEFT - RIGHT)) / Math.max(1, last)
  const y = (value) => HEIGHT - 28 - (value / top) * (HEIGHT - 46)
  const every = Math.ceil(days.length / Math.max(2, Math.floor(width / 72)))
  const point = at === null ? null : Math.min(at, last)
  const dayName = (day) => (day === today ? 'Today' : shortDate(day))

  const move = (event) => {
    const left = event.currentTarget.getBoundingClientRect().left
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - left - LEFT) / (width - LEFT - RIGHT)) * last))))
  }
  const key = (event) => {
    const change = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!change) return
    event.preventDefault()
    setAt((now) => Math.min(last, Math.max(0, (now ?? last + 1) + change)))
  }

  return (
    <div className="adm-chart" aria-busy={busy || undefined}>
      <div className="adm-legend" role="group" aria-label="Lines to show">
        {series.map((line) => (
          <button key={line.name} type="button" className="adm-legendkey" aria-pressed={!hidden.includes(line.name)}
            onClick={() => setHidden((old) => (old.includes(line.name) ? old.filter((name) => name !== line.name) : [...old, line.name]))}>
            <i style={{ background: line.colour }} />{line.name}
          </button>
        ))}
      </div>
      <div className="adm-plot" ref={box}>
        <svg className="adm-lines" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} tabIndex={0} role="img"
          aria-label={`${what}. ${series.map((line) => `${line.name}: ${line.values.reduce((sum, value) => sum + value, 0)} in ${days.length} days`).join(', ')}. Use the left and right arrow keys to read each day.`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          {Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step).map((value) => (
            <g key={value}><path d={`M${LEFT} ${y(value)}H${width - RIGHT}`} stroke="var(--line)" /><text x={LEFT - 9} y={y(value) + 4} textAnchor="end">{value}</text></g>
          ))}
          {days.map((day, index) => ((last - index) % every ? null : <text key={day} x={Math.min(x(index), width - 20)} y={HEIGHT - 7} textAnchor="middle">{dayName(day)}</text>))}
          {point === null ? null : <path d={`M${x(point)} 12V${HEIGHT - 28}`} stroke="var(--mut)" />}
          {shown.map((line) => (
            <g key={line.name}>
              <path className="adm-line" pathLength="1" stroke={line.colour} d={`M${line.values.map((value, index) => `${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join('L')}`} />
              {line.values.map((value, index) => (days.length < 15 || index === point
                ? <circle key={days[index]} cx={x(index)} cy={y(value)} r={index === point ? 5 : 4} fill={line.colour} stroke="var(--bg)" strokeWidth="2" /> : null))}
            </g>
          ))}
        </svg>
        <div className="adm-tip" role="status" hidden={point === null}
          style={point === null ? undefined : x(point) > width / 2 ? { right: width - x(point) + 14 } : { left: x(point) + 14 }}>
          {point === null ? null : (
            <>
              {weekday(days[point])}
              {shown.map((line) => <div key={line.name}><i style={{ background: line.colour }} /><b>{line.values[point]}</b> {line.name}</div>)}
            </>
          )}
        </div>
      </div>
      <details className="adm-details">
        <summary>Show as a table</summary>
        <table className="adm-tbl">
          <caption className="adm-sr">{what}</caption>
          <thead><tr><th scope="col">Day</th>{series.map((line) => <th key={line.name} scope="col">{line.name}</th>)}</tr></thead>
          <tbody>{days.map((day, index) => <tr key={day}><th scope="row">{dayName(day)}</th>{series.map((line) => <td key={line.name}>{line.values[index]}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </div>
  )
}
