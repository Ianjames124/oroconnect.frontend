/** A month in which each date shows its strongest notice. */
import { longDate } from '../../admin-ui/format.js'
import Icon from '../../admin-ui/Icon.jsx'
import { monthOf, NOTICE_TYPE } from './visitData.js'

const STRENGTH = ['unavailable', 'warning', 'info']
const strongest = (notices) => [...notices].sort((a, b) => STRENGTH.indexOf(a.type) - STRENGTH.indexOf(b.type))[0]

export default function MonthCalendar({ month, today, value, notices, onChange }) {
  const { before, days } = monthOf(month)
  return (
    <div className="adm-month">
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => <span key={name} aria-hidden="true">{name}</span>)}
      {days.map((day, index) => {
        const all = notices.filter((notice) => notice.date === day)
        const notice = strongest(all)
        const label = [longDate(day), ...all.map((item) => `${NOTICE_TYPE[item.type]?.[0] ?? item.type}: ${item.message}`)].join(', ')
        return (
          <button key={day} type="button" style={index ? undefined : { gridColumnStart: before + 1 }} aria-pressed={day === value} aria-label={label} title={notice?.message}
            data-type={notice?.type} data-today={day === today || undefined} onClick={() => onChange(day)}>
            <span>{index + 1}</span>
            {notice ? <small><Icon name={NOTICE_TYPE[notice.type]?.[2] ?? 'info'} /><span>{notice.message}</span></small> : null}
          </button>
        )
      })}
    </div>
  )
}
