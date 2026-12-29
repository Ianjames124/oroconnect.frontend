/** Marks a resident active, inactive, moved out or deceased. The reason stays in the record's history. */
import { useState } from 'react'
import { Field, Person } from '../../admin-ui/parts.jsx'
import ReasonDialog from '../../admin-ui/ReasonDialog.jsx'
import { changeStatus, MASTERLIST_STATUS, nameOf, purokOf, statusOf } from './residentData.js'

export default function ResidentStatusDialog({ resident, onDone, onRefused, onClose }) {
  const current = statusOf(resident)
  const [status, setStatus] = useState('')
  return (
    <ReasonDialog title="Change status" confirm="Change status" ready={Boolean(status)} help="Only staff see this. The resident gets no notice."
      save={(reason) => changeStatus(resident, status, reason)} onDone={() => onDone(status)} onRefused={onRefused} onClose={onClose}>
      {({ busy, checked }) => (
        <>
          <Person name={nameOf(resident)} detail={purokOf(resident.purok)} />
          <p>Only active residents are in the downloaded list and can be chosen for a walk-in request.</p>
          <Field label="New status" help={`Now: ${MASTERLIST_STATUS[current]?.[0] ?? current}`} error={checked && !status ? 'Choose the new status.' : ''}>
            {(props) => (
              <select {...props} disabled={busy} value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Choose a status</option>
                {Object.entries(MASTERLIST_STATUS).filter(([key]) => key !== current).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
              </select>
            )}
          </Field>
        </>
      )}
    </ReasonDialog>
  )
}
