import { Pill } from '../../admin-ui/parts.jsx'
import { NOTICE_TYPE, statusOf, VISIT_STATUS } from './visitData.js'

export function VisitPill({ visit }) {
  const status = statusOf(visit)
  const [label, tone, icon] = VISIT_STATUS[status] ?? [status || 'Unknown']
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

export function NoticePill({ type }) {
  const [label, tone, icon] = NOTICE_TYPE[type] ?? [type || 'Unknown']
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}
