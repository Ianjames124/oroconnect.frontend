/**
 * What the paper will say, before the real PDF is made. The wording is the barangay's three official forms.
 * Only what is known is filled in; the rest stays blank, as on the form.
 */
import { manilaNow } from '../../admin-ui/format.js'

const ORDINAL = { one: 'st', two: 'nd', few: 'rd', other: 'th' }
const ordinals = new Intl.PluralRules('en', { type: 'ordinal' })

function issued(ymd) {
  const [year, month, day] = ymd.split('-').map(Number)
  const name = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
  return <>Issued this <mark>{day}{ORDINAL[ordinals.select(day)]}</mark> day of <mark>{name}</mark>, {year}</>
}

const Blank = ({ value, name }) => (value ? <mark>{value}</mark> : <span className="adm-blank"><span className="adm-sr">{name}, not filled in</span></span>)

function Resident({ name, age, house, purok }) {
  return (
    <p>
      This is to certify that <Blank value={name} name="Name" />, <Blank value={age} name="Age" /> years of age is a bonafide resident of House No. <Blank value={house} name="House number" /> Purok <Blank value={purok} name="Purok" />, Barangay 34-Oro Site, Legazpi City.
    </p>
  )
}

function Business({ business = {}, today }) {
  const rows = [['This is to certify that', business.name], ['Located at', business.location], ['Owned/Managed by', business.owner], ['Postal Address', business.address]]
  return (
    <>
      <p className="adm-kind">
        {['New', 'Renewal'].map((kind) => <span key={kind}>({String(business.kind ?? '').toLowerCase() === kind.toLowerCase() ? <mark>✓</mark> : ' '}) {kind}</span>)}
      </p>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}:</dt><dd><Blank value={value} name={label} /></dd></div>)}</dl>
      <p>Is within the territorial jurisdiction of Barangay 34 Oro Site, Legazpi City, Albay, Philippines.</p>
      <p>{issued(today)} at Barangay 34, Oro Site, Legazpi City in connection with the application or renewal of Business License.</p>
    </>
  )
}

export default function CertificatePreview({ type, name, age, house, purok, purpose, business }) {
  const kind = String(type ?? '').toLowerCase()
  const today = manilaNow().date
  const isBusiness = kind === 'barangay business clearance'
  const isIndigency = kind === 'certificate of indigency'
  if (!isBusiness && !isIndigency && kind !== 'barangay certification') return null
  const zone = String(purok ?? '').replace(/^\s*(purok|prk\.?)\s*/i, '')
  return (
    <section className="adm-cert" aria-label={`Preview of the ${type}`}>
      <span className="adm-mark" aria-hidden="true">Preview</span>
      <header>Republic of the Philippines<br />Province of Albay, City of Legazpi<br /><b>Barangay 34 - Oro Site</b></header>
      <h4>{type}</h4>
      {isBusiness ? <Business business={business} today={today} /> : (
        <>
          <p className="adm-flush">TO WHOM IT MAY CONCERN,</p>
          <Resident name={name} age={age} house={house} purok={zone} />
          {isIndigency ? <p>This further certifies that he/she belongs to an indigent family.</p> : null}
          <p>This certification is issued upon request of the interested party for <Blank value={purpose} name="Purpose" /> purposes.</p>
          <p>{issued(today)}.</p>
        </>
      )}
    </section>
  )
}
