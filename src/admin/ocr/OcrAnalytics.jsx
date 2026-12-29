/** Reports, second tab: how well the IDs residents photograph can be read. */
import { useCallback, useState } from 'react'
import Bars from '../../admin-ui/Bars.jsx'
import { DataTable, EmptyState, ErrorState, ListState, Loading, Pager } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaDay, manilaNow } from '../../admin-ui/format.js'
import LineChart from '../../admin-ui/LineChart.jsx'
import { Button, Note, PageHead, Person, Select, Stats } from '../../admin-ui/parts.jsx'
import { useSource } from '../../admin-ui/useSource.js'
import { CONFIDENCE, daysUntil, idName, knownDays, loadScans, loadScanTotals, middle, perDay, PERIODS, scanName, seconds, shortenedTo } from '../reports/reportData.js'
import ScanDrawer, { ScanPill } from '../reports/ScanDrawer.jsx'

const SHOWN = 8

export default function OcrAnalytics() {
  const today = manilaNow().date
  const [period, setPeriod] = useState('14')
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const totals = useSource(useCallback((signal) => loadScanTotals(Number(period), signal), [period]))
  const recent = useSource(loadScans)

  const days = daysUntil(today, Number(period))
  const scans = (recent.data ?? []).filter((scan) => manilaDay(scan.created_at) >= days[0])
  const known = knownDays(days, recent.data ?? [])
  const { data: sums } = totals
  const none = sums?.scans === 0 && recent.data && !scans.length

  return (
    <>
      <PageHead title="ID scanning" actions={<Select label="Period" value={period} onChange={(next) => { setPeriod(next); setPage(1) }} options={PERIODS} />}>
        How well OroConnect reads the IDs residents upload.
      </PageHead>
      {sums && !sums.ready ? <Note className="adm-banner">Reading IDs is not set up on the server, so residents type their details themselves.</Note> : null}
      {totals.error ? <Note tone="x" icon="alert" role="alert" className="adm-banner" action={<Button variant="soft" small onClick={totals.reload}>Try again</Button>}>The totals could not be loaded. {totals.error}</Note> : null}
      {none ? <EmptyState title="No scans in this period">Results appear once residents upload an ID.</EmptyState> : (
        <>
          <Stats items={[
            [sums && (sums.rate === null ? null : `${sums.rate}%`), 'read successfully'], [sums?.scans.toLocaleString(), 'scans'], [sums?.failed.toLocaleString(), 'failed'],
            [seconds(middle(scans.map((scan) => scan.processing_time_ms))) || null, 'typical time'],
          ]} />
          <div className="adm-wide">
            <section>
              <h2 className="adm-h2">Scans per day</h2>
              {recent.error ? <ErrorState what="Scans per day" message={recent.error} onRetry={recent.reload} /> : !recent.data ? <Loading what="scans per day" rows={4} />
                : !known.length ? <p className="adm-mut">There were too many scans today to draw a line for each day.</p> : (
                  <>
                    <LineChart what="Scans per day" days={known} today={today} busy={recent.busy} series={[
                      { name: 'Read', colour: 'var(--c2)', values: perDay(known, scans.filter((scan) => scan.status === 'success'), (scan) => scan.created_at) },
                      { name: 'Failed', colour: 'var(--c3)', values: perDay(known, scans.filter((scan) => scan.status !== 'success'), (scan) => scan.created_at) },
                    ]} />
                    {shortenedTo(known, days) ? <p className="adm-mut adm-sm">{shortenedTo(known, days)}</p> : null}
                  </>
                )}
            </section>
            <section className="adm-form">
              <h2 className="adm-h2">IDs people use</h2>
              {totals.error ? <p className="adm-mut">Shown again once the totals load.</p> : !sums ? <Loading what="the kinds of ID" rows={3} /> : <Bars items={sums.types} colour="var(--c2)" />}
              {sums && sums.scans > sums.failed ? <><h2 className="adm-h2 adm-next">How much could be read</h2><Bars items={sums.levels} colour="var(--c2)" /></> : null}
            </section>
          </div>
          <section className="adm-section">
            <h2 className="adm-h2">Recent scans</h2>
            <ListState what="Recent scans" loading={!recent.data} error={recent.error} count={scans.length} onRetry={recent.reload}
              empty={<EmptyState title="No scans in this period">Results appear once residents upload an ID.</EmptyState>}>
              <DataTable caption="Recent scans" rows={scans.slice((page - 1) * SHOWN, page * SHOWN)} onOpen={setOpened} openLabel={(scan) => `Open scan ${scan.id}, ${scanName(scan)}`} columns={[
                { key: 'who', title: 'Resident', cell: (scan) => <Person name={scanName(scan)} detail={idName(scan.id_type)} /> },
                { key: 'confidence', title: 'Confidence', cell: (scan) => CONFIDENCE[scan.confidence]?.[0] ?? '–' },
                { key: 'time', title: 'Time', cell: (scan) => seconds(scan.processing_time_ms) || '–' },
                { key: 'when', title: 'Scanned', cell: (scan) => capital(dayTime(scan.created_at, today)) },
                { key: 'result', title: 'Result', cell: (scan) => <ScanPill scan={scan} /> },
              ]} />
              <Pager page={page} pageSize={SHOWN} total={scans.length} onPage={setPage} />
            </ListState>
          </section>
        </>
      )}
      {opened ? <ScanDrawer scan={opened} scans={scans} onMove={setOpened} onClose={() => setOpened(null)} /> : null}
    </>
  )
}
