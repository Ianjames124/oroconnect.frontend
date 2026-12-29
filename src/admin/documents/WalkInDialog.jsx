/** A request made at the counter, with the paper shown as it is filled in. */
import { useRef, useState } from 'react'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { manilaNow } from '../../admin-ui/format.js'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note, Segmented } from '../../admin-ui/parts.jsx'
import ResidentPicker from '../../admin-ui/ResidentPicker.jsx'
import { list, problem, read, send } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import CertificatePreview from './CertificatePreview.jsx'
import { documentRequestKey, peso, shortType } from './documentWorkflow.js'

const loadTypes = (signal) => read('/documents/types', undefined, signal)
  .then((data) => list(data.document_types).filter((type) => Number(type.is_active) === 1))

const BUSINESS = [
  ['business_name', 'Business name', 200], ['business_location', 'Business location', 500],
  ['owner_manager', 'Owner or manager', 255], ['postal_address', 'Postal address', 500],
]
const NO_BUSINESS = { application_type: 'new', business_name: '', business_location: '', owner_manager: '', postal_address: '' }

function ageOf(birthdate) {
  const born = String(birthdate ?? '').slice(0, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(born)) return ''
  const today = manilaNow().date
  return Number(today.slice(0, 4)) - Number(born.slice(0, 4)) - (today.slice(5) < born.slice(5) ? 1 : 0)
}

export default function WalkInDialog({ resident: chosen = null, onClose, onCreated }) {
  const types = useSource(loadTypes)
  const [resident, setResident] = useState(chosen)
  const [typeId, setTypeId] = useState(null)
  const [purposeCode, setPurposeCode] = useState('')
  const [custom, setCustom] = useState('')
  const [business, setBusiness] = useState(NO_BUSINESS)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const retry = useRef(null)

  const type = types.data?.find((item) => item.id === typeId) ?? types.data?.[0]
  const option = type?.purpose_options?.find((item) => item.value === purposeCode)
  const isBusiness = type?.name?.toLowerCase() === 'barangay business clearance'
  const missing = {
    resident: !resident, purpose: !option, custom: option?.custom === true && !custom.trim(),
    ...Object.fromEntries(BUSINESS.map(([key]) => [key, isBusiness && !business[key].trim()])),
  }
  const need = (key, text) => (checked && missing[key] ? text : '')

  const submit = async (event) => {
    event.preventDefault()
    if (lock.current || !type) return
    setChecked(true)
    if (Object.values(missing).some(Boolean)) return
    lock.current = true
    setSaving(true)
    setError('')
    try {
      const body = {
        resident_id: Number(resident.id), document_type_id: Number(type.id), purpose_code: purposeCode,
        ...(option.custom === true ? { custom_purpose: custom.trim() } : {}),
        ...(isBusiness ? Object.fromEntries(Object.entries(business).map(([key, value]) => [key, value.trim()])) : {}),
      }
      // The same form sent twice, for example after a lost connection, makes one request.
      const signature = JSON.stringify(body)
      if (retry.current?.signature !== signature) retry.current = { signature, key: documentRequestKey() }
      await send('/admin/document-request/create', { ...body, request_key: retry.current.key })
      onCreated(resident, type)
    } catch (failure) {
      setError(problem(failure))
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <Dialog wide title="Walk-in request" busy={saving} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-walkin" busy={saving} disabled={!type}>Create request</Button>
      </>
    )}>
      {types.error ? <ErrorState what="The document types" message={types.error} onRetry={types.reload} /> : null}
      {!types.data && !types.error ? <Loading what="document types" rows={4} /> : null}
      {types.data?.length === 0 ? <Note tone="w">No document is open for requests. Open one in Types and fees first.</Note> : null}
      {type ? (
        <div className="adm-half">
          <form id="adm-walkin" className="adm-form" noValidate onSubmit={submit}>
            {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
            <div>
              <ResidentPicker value={resident} onChange={setResident} disabled={saving} />
              {need('resident', 'x') ? <p className="adm-problem" role="alert">Choose a resident from the list.</p> : null}
            </div>
            <div className="adm-f">
              <span id="adm-doc">Document</span>
              <div className="adm-chips" role="group" aria-labelledby="adm-doc">
                {types.data.map((item) => (
                  <button key={item.id} type="button" className="adm-chip" aria-pressed={item === type} disabled={saving}
                    onClick={() => { setTypeId(item.id); setPurposeCode(''); setCustom('') }}>
                    {shortType(item.name)}, {item.fee_centavos == null ? 'no fee set' : peso(item.fee_centavos)}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Purpose" error={need('purpose', 'Choose the purpose.')}
              help={type.purposes_provisional ? 'These suggestions are not yet confirmed by the barangay.' : undefined}>
              {(props) => (
                <select {...props} disabled={saving} value={purposeCode} onChange={(event) => { setPurposeCode(event.target.value); setCustom('') }}>
                  <option value="">Choose a purpose</option>
                  {(type.purpose_options ?? []).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              )}
            </Field>
            {option?.custom === true ? (
              <Field label="Write the purpose" error={need('custom', 'Write the purpose.')}>
                {(props) => <input {...props} maxLength={2000} disabled={saving} value={custom} onChange={(event) => setCustom(event.target.value)} />}
              </Field>
            ) : null}
            {isBusiness ? (
              <>
                <div className="adm-f">
                  <span>Application</span>
                  <Segmented label="Application" value={business.application_type} onChange={(value) => setBusiness({ ...business, application_type: value })}
                    options={[{ value: 'new', label: 'New' }, { value: 'renewal', label: 'Renewal' }]} />
                </div>
                {BUSINESS.map(([key, label, limit]) => (
                  <Field key={key} label={label} error={need(key, 'This is printed on the clearance.')}>
                    {(props) => <input {...props} maxLength={limit} disabled={saving} value={business[key]} onChange={(event) => setBusiness({ ...business, [key]: event.target.value })} />}
                  </Field>
                ))}
              </>
            ) : null}
          </form>
          <CertificatePreview type={type.name} name={resident?.display_name || resident?.account_name} age={ageOf(resident?.birthdate)} house={resident?.house_no} purok={resident?.purok}
            purpose={option?.custom === true ? custom.trim() : option?.label}
            business={{ kind: business.application_type, name: business.business_name, location: business.business_location, owner: business.owner_manager, address: business.postal_address }} />
        </div>
      ) : null}
    </Dialog>
  )
}
