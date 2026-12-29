import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../../admin-ui/shell.js'
import { knownDays, middle, shortenedTo } from '../reports/reportData.js'
import OcrAnalytics from './OcrAnalytics.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock('../../api/axios.js', () => ({ default: api }))

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const down = () => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true }))
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString()
const scan = (id, more = {}) => ({
  id, user_id: null, id_type: 'national_id', extracted_name: `Synthetic Person ${id}`, extracted_address: null, extracted_birthdate: '1990-05-01', extracted_id_number: '0000',
  confidence: 'medium', image_path: 'private/key', processing_time_ms: 1000 * id, status: 'success', created_at: ago(0), raw_text: null, account_email: null, ...more,
})
let sums, scans, detail
beforeEach(() => {
  scans = () => ok({ scans: [scan(1), scan(2, { status: 'failed', confidence: 'low', extracted_name: null }), scan(3, { id_type: 'postal_id' }), scan(4, { created_at: ago(20) })] })
  sums = ({ days }) => ok({ window_days: days, attempts: 3, successes: 2, success_rate: 66.7, provider_configured: true, breakdown: [
    { id_type: 'national_id', status: 'success', confidence: 'medium', total: 1 }, { id_type: 'national_id', status: 'failed', confidence: 'low', total: 1 },
    { id_type: 'postal_id', status: 'success', confidence: 'medium', total: 1 }] })
  detail = (id) => ok({ log: { ...scan(id), raw_text: `TEXT OF ${id}` } })
  api.get.mockReset().mockImplementation((path, { params } = {}) => (path === '/ocr/analytics' ? sums(params) : path === '/ocr/recent' ? scans() : detail(Number(path.split('/').at(-1)))))
})
const toast = vi.fn()
const show = () => render(<ShellContext.Provider value={{ toast }}><OcrAnalytics /></ShellContext.Provider>)
const stat = (label) => screen.getByText(label, { selector: 'dt' }).nextSibling.textContent

it('shows the server’s totals and only the scans of the chosen period', async () => {
  show()
  expect(await screen.findByText('Synthetic Person 1')).toBeTruthy()
  await waitFor(() => expect(stat('read successfully')).toBe('66.7%'))
  expect([stat('scans'), stat('failed'), stat('typical time')]).toEqual(['3', '1', '2.0 s'])
  expect(screen.getByText('PhilSys National ID', { selector: '.adm-bars span' }).closest('li').textContent).toBe('PhilSys National ID2')
  expect(screen.getByText('Two or three details').closest('li').textContent).toBe('Two or three details2')
  expect(screen.getByText('Name not read')).toBeTruthy()
  expect(screen.queryByText('Synthetic Person 4')).toBeNull()
  fireEvent.change(screen.getByLabelText('Period'), { target: { value: '30' } })
  expect(await screen.findByText('Synthetic Person 4')).toBeTruthy()
  expect(api.get.mock.calls.some(([path, options]) => path === '/ocr/analytics' && options.params.days === 30)).toBe(true)
})

it('opens a scan, moves to the next one and copies what was read', async () => {
  const writeText = vi.fn().mockResolvedValue()
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Open scan 1, Synthetic Person 1' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(await dialog.findByText('TEXT OF 1')).toBeTruthy()
  expect(dialog.getByText('May 1, 1990')).toBeTruthy()
  expect(dialog.getByText('Address').nextSibling.textContent).toBe('Not read')
  expect(dialog.getByRole('button', { name: 'Newer' }).disabled).toBe(true)
  fireEvent.click(dialog.getByRole('button', { name: 'Older' }))
  expect(dialog.queryByText('TEXT OF 1')).toBeNull()
  expect(await dialog.findByText('TEXT OF 2')).toBeTruthy()
  await act(async () => { fireEvent.click(dialog.getByRole('button', { name: 'Copy text' })) })
  expect(writeText).toHaveBeenLastCalledWith('TEXT OF 2')
  await act(async () => { fireEvent.click(dialog.getByRole('button', { name: 'Copy details' })) })
  expect(writeText.mock.lastCall[0]).toContain('"id": 2')
  expect(writeText.mock.lastCall[0]).not.toMatch(/image_path|raw_text/)
})

it('refuses the details of another scan', async () => {
  detail = () => ok({ log: scan(99, { raw_text: 'SOMEONE ELSE' }) })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Open scan 1, Synthetic Person 1' }))
  expect(await screen.findByText('The server sent another scan.')).toBeTruthy()
  expect(screen.queryByText('SOMEONE ELSE')).toBeNull()
})

it('never shows a failure as zero scans', async () => {
  sums = down
  scans = down
  show()
  expect(await screen.findByText('Scans per day could not be loaded')).toBeTruthy()
  expect(stat('scans')).toBe('–')
  expect(screen.queryByText('No scans in this period')).toBeNull()
})

it('says so when there are no scans, or when reading is not set up', async () => {
  sums = () => ok({ attempts: 0, successes: 0, success_rate: null, breakdown: [], provider_configured: false })
  scans = () => ok({ scans: [] })
  show()
  expect(await screen.findByText('No scans in this period')).toBeTruthy()
  expect(screen.getByText(/not set up on the server/)).toBeTruthy()
})

it('leaves out days for which the server’s latest 50 scans may be incomplete', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-22']
  const at = (day) => ({ created_at: `${day}T04:00:00Z` })
  expect(knownDays(days, [at('2026-12-22'), at('2026-12-21')])).toEqual(days)
  const full = [...Array(49).fill(at('2026-12-22')), at('2026-12-20')]
  expect(knownDays(days, full)).toEqual(['2026-12-21', '2026-12-22'])
  expect(shortenedTo(knownDays(days, full), days)).toBe('Only the latest 50 scans can be listed, so the lines start on Dec 21.')
  expect(shortenedTo(days, days)).toBe('')
  expect([middle([]), middle([5, 1, 900]), middle([1, 2]), middle([null, 4])]).toEqual([null, 5, 1.5, 4])
})
