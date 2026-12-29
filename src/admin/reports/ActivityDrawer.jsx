/** Everything the log kept about one action. */
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Person, Pill } from '../../admin-ui/parts.jsx'
import { Facts } from '../residents/ResidentParts.jsx'
import { actorOf, areaOf, recordedOf, whatOf } from './reportData.js'

/** `onOnly(filter)`: show only this person's actions, or only this kind of action. */
export default function ActivityDrawer({ item, onOnly, onClose }) {
  const recorded = recordedOf(item)
  return (
    <Drawer title={whatOf(item)} onClose={onClose}>
      <div className="adm-between"><Person name={actorOf(item)} detail={capital(String(item.actor?.role ?? ''))} /><Pill>{areaOf(item)}</Pill></div>
      <Facts rows={[
        ['When', capital(dayTime(item.created_at, manilaNow().date))],
        ['Result', item.result === 'denied' ? 'Refused' : 'Done and recorded'],
        ['About', item.target?.id ? `Account ${item.target.id}` : 'No account'],
        ['Log number', item.id],
      ]} />
      <section>
        <h3 className="adm-h3">Recorded details</h3>
        {recorded.length ? <Facts rows={recorded} /> : <p className="adm-mut">The log kept nothing more about this.</p>}
      </section>
      <div className="adm-row">
        {item.actor?.id ? <Button variant="soft" onClick={() => onOnly({ actor_id: String(item.actor.id) })}>Everything by {actorOf(item)}</Button> : null}
        <Button variant="soft" onClick={() => onOnly({ action: item.action })}>Every “{whatOf(item)}”</Button>
      </div>
    </Drawer>
  )
}
