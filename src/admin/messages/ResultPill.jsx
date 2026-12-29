import { Pill } from '../../admin-ui/parts.jsx'
import { resultOf } from './messageData.js'

export default function ResultPill({ row }) {
  const [label, tone, icon] = resultOf(row)
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}
