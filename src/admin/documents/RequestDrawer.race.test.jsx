import { beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import api from '../../api/axios.js'
import RequestDrawer from './RequestDrawer.jsx'

vi.mock('../../api/axios.js', () => ({ default: { get: vi.fn() } }))

let status, fee, receipt
const onDecide = vi.fn()
const onPay = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  fee = { amount_centavos: 7000 }
  receipt = null
  api.get.mockImplementation(async (url, options) => ({ data: { success: true, data: url.startsWith('/document/')
    ? { fee, receipt }
    : { request_id: options.params.request_id, current_status: status, history: [], history_matches_current_status: false } } }))
})
async function mount(request) {
  status = request.status
  render(<RequestDrawer request={{ id: 77, resident_id: 12, resident_name: 'Synthetic Resident', document_type: 'Barangay Certification', purpose: 'Employment Requirement', request_source: 'online', created_at: '2026-01-05 09:00:00', ...request }}
    onClose={vi.fn()} onDecide={onDecide} onPay={onPay} onStale={vi.fn()} />)
  await screen.findByText('No recorded status history is available for this request.')
}
const names = () => ['Accept', 'Reject', 'Start', 'Mark ready', 'Release', 'Record payment'].filter((name) => screen.queryByRole('button', { name, exact: true }))

it.each([
  ['pending', ['Accept']], ['approved', ['Start', 'Record payment']], ['in_progress', ['Mark ready', 'Record payment']],
  ['ready_for_pickup', ['Record payment']], ['released', ['Record payment']], ['rejected', []],
])('offers only the steps that %s allows, with the payment before the release', async (state, wanted) => {
  await mount({ status: state })
  await screen.findByText('Unpaid')
  expect(names()).toEqual(wanted)
})

it('starts at In progress, and shows Accepted only on an older request that still waits there', async () => {
  const steps = () => [...document.querySelectorAll('.adm-steps li')].map((item) => item.textContent)
  await mount({ status: 'in_progress' })
  expect(steps()).toEqual(['In progress', 'Ready for pickup', 'Released'])
  cleanup()
  await mount({ status: 'approved' })
  expect(steps()).toEqual(['Accepted', 'In progress', 'Ready for pickup', 'Released'])
})

it('offers the release once the payment is recorded', async () => {
  receipt = { receipt_number: 'OR-2026-000009' }
  await mount({ status: 'ready_for_pickup' })
  expect(await screen.findByText(/OR-2026-000009/)).toBeTruthy()
  expect(names()).toEqual(['Release'])
  fireEvent.click(screen.getByRole('button', { name: 'Release' }))
  expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: 77 }), 'released')
})

it('shows the purpose of an old request as it was written, and no preview for a paper that is no longer made', async () => {
  await mount({ status: 'released', document_type: 'Barangay Clearance', purpose: 'Legacy free text purpose' })
  expect(screen.getByText('Legacy free text purpose')).toBeTruthy()
  expect(screen.queryByRole('region', { name: /^Preview of/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Preview clearance' })).toBeTruthy()
})

it('shows who, how and the business of a clearance, and the reason of a rejection', async () => {
  await mount({ status: 'rejected', admin_notes: 'Wrong address', document_type: 'Barangay Business Clearance', request_source: 'walk_in', user_email: 'r@example.test', user_phone: '0917', business_application_type: 'renewal', business_name: 'Synthetic Store', business_location: 'Purok 1', owner_manager: 'Owner', postal_address: 'Box 1' })
  for (const text of ['Wrong address', 'Renewal', 'r@example.test', '0917']) expect(screen.getAllByText(text, { exact: false }).length).toBeGreaterThan(0)
  expect(screen.getAllByText('Synthetic Store')).toHaveLength(2)
  expect(screen.getByText(/walk-in/)).toBeTruthy()
})
