/** Reports, third tab: how quickly IDs are checked, and what was decided. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Bars from '../admin-ui/Bars.jsx'
import { DataTable, EmptyState, ErrorState, Loading, Pager } from '../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../admin-ui/format.js'
import LineChart from '../admin-ui/LineChart.jsx'
import { PageHead, Person, Select, Stats } from '../admin-ui/parts.jsx'
import { useSource } from '../admin-ui/useSource.js'
import { daysUntil, idName, loadChecks, PERIODS, resultsOf } from '../admin/reports/reportData.js'
import CaseDrawer from '../admin/verification/CaseDrawer.jsx'
import { StagePill } from '../admin/verification/CaseParts.jsx'
import { personOf, took } from '../admin/verification/verificationData.js'
import '../admin/residents/residents.css'

const SHOWN = 8

export default function IdentityVerification() {
  const today = manilaNow().date
  const [period, setPeriod] = useState('14')
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const { data: checks, error, busy, reload } = useSource(loadChecks)

  const days = daysUntil(today, Number(period))
  const results = checks && resultsOf(checks, days)

  return (
    <>
      <PageHead title="Verification results" actions={(
        <>
          <Select label="Period" value={period} onChange={(next) => { setPeriod(next); setPage(1) }} options={PERIODS} />
          <Link className="adm-btn" to="/verification-queue">Check IDs</Link>
        </>
      )}>How quickly IDs are checked, and what was decided.</PageHead>
      {error ? <ErrorState what="Verification results" message={error} onRetry={reload} /> : !results ? <Loading what="verification results" rows={8} />
        : !checks.length ? <EmptyState title="No ID checks yet">Results appear after the first ID is approved or rejected.</EmptyState> : (
          <>
            <Stats items={[
              [took(results.byHand) || null, 'typical time to decide by hand'], [results.decided.length.toLocaleString(), 'decided'], [results.open.length.toLocaleString(), 'still waiting'],
              [results.approvedToday, 'approved today'], [results.rejectedToday, 'rejected today'],
            ]} />
            {results.decided.length || results.sent.length ? (
              <div className="adm-wide">
                <section>
                  <h2 className="adm-h2">Decisions per day</h2>
                  <LineChart what="Decisions per day" days={days} today={today} busy={busy} series={[
                    { name: 'Approved', colour: 'var(--c2)', values: results.approved }, { name: 'Rejected', colour: 'var(--c3)', values: results.rejected },
                    { name: 'New checks', colour: 'var(--c1)', values: results.sentPerDay },
                  ]} />
                </section>
                <section className="adm-form">
                  <h2 className="adm-h2">Who decided</h2>
                  {results.who.length ? <Bars items={results.who} colour="var(--c2)" /> : <p className="adm-mut">Nothing was decided in this period.</p>}
                  {results.types.length ? <><h2 className="adm-h2 adm-next">IDs people sent</h2><Bars items={results.types} colour="var(--c2)" /></> : null}
                </section>
              </div>
            ) : <EmptyState title="No decisions in this period">Choose a longer period to see older ones.</EmptyState>}
            <div className="adm-half adm-section">
              <section className="adm-form">
                <h2 className="adm-h2">How long people have waited</h2>
                {results.open.length ? <Bars items={results.waits} colour="var(--c1)" /> : <p className="adm-mut">No one is waiting.</p>}
              </section>
              <section className="adm-form">
                <h2 className="adm-h2">Every ID check so far</h2>
                <Bars items={results.stages} colour="var(--c2)" />
              </section>
            </div>
            {results.decided.length ? (
              <section className="adm-section">
                <h2 className="adm-h2">Latest decisions</h2>
                <DataTable caption="Latest decisions" rows={results.decided.slice((page - 1) * SHOWN, page * SHOWN)} onOpen={(row) => setOpened(row.id)} openLabel={(row) => `Open the ID check of ${personOf(row)}`} columns={[
                  { key: 'who', title: 'Resident', cell: (row) => <Person name={personOf(row)} detail={row.government_id_type ? idName(row.government_id_type) : 'No ID sent'} /> },
                  { key: 'by', title: 'Decided by', cell: (row) => row.by },
                  { key: 'took', title: 'Took', cell: (row) => took(row.approval_turnaround_minutes) || '–' },
                  { key: 'when', title: 'Decided', cell: (row) => capital(dayTime(row.decided_at, today)) },
                  { key: 'result', title: 'Result', cell: (row) => <StagePill status={row.verification_status} /> },
                ]} />
                <Pager page={page} pageSize={SHOWN} total={results.decided.length} onPage={setPage} />
              </section>
            ) : null}
          </>
        )}
      {opened ? <CaseDrawer id={opened} onClose={() => setOpened(null)} onChanged={reload} /> : null}
    </>
  )
}
