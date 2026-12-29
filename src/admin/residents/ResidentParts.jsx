/** Small pieces shared by the resident pages. */
import { Pill } from '../../admin-ui/parts.jsx'
import { ACCOUNT_STATUS, MASTERLIST_STATUS, statusOf } from './residentData.js'

function StatePill({ states, status }) {
  const [label, tone, icon] = states[status] ?? [String(status ?? 'Unknown').replaceAll('_', ' ')]
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

export const MasterlistPill = ({ resident }) => <StatePill states={MASTERLIST_STATUS} status={statusOf(resident)} />
export const AccountPill = ({ status }) => <StatePill states={ACCOUNT_STATUS} status={status} />

/** `rows`: [[label, value], …]; false entries are left out. */
export function Facts({ rows }) {
  return <dl className="adm-kv">{rows.filter(Boolean).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
