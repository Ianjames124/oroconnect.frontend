import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api/axios.js'
import Payments from './Payments.jsx'

vi.mock('../api/axios.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const rows = [
  { id: 1, resident_name: 'Juan Cruz', document_type: 'Barangay Clearance', status: 'approved', amount_centavos: 5000, receipt_number: null },
  { id: 2, resident_name: 'Maria Santos', document_type: 'Barangay Certification', status: 'released', amount_centavos: 3000, receipt_number: 'OR-2026-000001' },
  { id: 3, resident_name: 'Pedro Reyes', document_type: 'Certificate of Indigency', status: 'approved', amount_centavos: 0, receipt_number: null },
  { id: 4, resident_name: 'Ana Lim', document_type: 'Barangay Clearance', status: 'pending', amount_centavos: 5000, receipt_number: null },
]
let failing
beforeEach(() => {
  vi.clearAllMocks()
  failing = []
  api.get.mockImplementation(async (url) => {
    if (failing.includes(url)) throw new Error('Down')
    return { data: { success: true, data: {
      '/admin/documents/queue': { requests: rows.map(({ amount_centavos, receipt_number, ...row }) => ({ ...row, known: [amount_centavos, receipt_number].length })), counts: { all: 4 } },
      '/documents': { items: rows.map(({ id, amount_centavos, receipt_number }) => ({ id, amount_centavos, receipt_number, user_name: null })), total: 4 },
      '/admin/statistics/financial': { receipts_issued: 1, total_centavos: 3000 },
    }[url] } }
  })
})
const mount = () => render(<MemoryRouter><Payments /></MemoryRouter>)
const rowOf = async (name) => within((await screen.findByText(name)).closest('tr'))

it('shows walk-ins by name, what each request owes, and the totals', async () => {
  mount()
  expect((await rowOf('Juan Cruz')).getByText('Unpaid')).toBeTruthy()
  expect((await rowOf('Maria Santos')).getByText('OR-2026-000001')).toBeTruthy()
  expect((await rowOf('Pedro Reyes')).getAllByText('Free')).toHaveLength(2)
  // Not accepted yet, so there is nothing to collect.
  expect((await rowOf('Ana Lim')).queryByRole('button', { name: /Record payment/ })).toBeNull()
  expect(screen.getByText('collected on 1 request in the last 365 days').nextSibling.textContent).toBe('₱30')
  expect(screen.getByText('still to collect on 1 request').nextSibling.textContent).toBe('₱50')
})

it('filters by payment and finds a receipt number', async () => {
  mount()
  await screen.findByText('Juan Cruz')
  fireEvent.click(screen.getByRole('button', { name: 'Free' }))
  expect(screen.getAllByRole('row')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'All' }))
  fireEvent.change(screen.getByLabelText('Search resident, email or receipt'), { target: { value: '000001' } })
  expect(screen.getAllByRole('row')).toHaveLength(2)
  expect(screen.getByText('Maria Santos')).toBeTruthy()
})

it('records a payment once, with a SHA-256 evidence digest', async () => {
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(new Uint8Array(32).fill(0xab).buffer) } })
  api.post.mockResolvedValue({ data: { success: true, data: { receipt_number: 'OR-2026-000002' } } })
  mount()
  fireEvent.click((await rowOf('Juan Cruz')).getByRole('button', { name: /Record payment/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
  expect(screen.getByRole('alert').textContent).toContain('Write the number')
  fireEvent.change(screen.getByLabelText('Printed receipt number'), { target: { value: '50' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
  expect(screen.getByRole('alert').textContent).toContain('That is the amount')
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Printed receipt number'), { target: { value: ' RB-001 ' } })
  fireEvent.submit(document.getElementById('adm-payment'))
  fireEvent.submit(document.getElementById('adm-payment'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/document-request/receipt', { request_id: 1, payment_ref: 'RB-001', evidence_sha256: 'ab'.repeat(32) })
})

it('keeps the form open with the server’s words when the payment is refused', async () => {
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(new Uint8Array(32).buffer) } })
  api.post.mockRejectedValue({ response: { status: 409, data: { message: 'A receipt has already been issued.' } } })
  mount()
  fireEvent.click((await rowOf('Juan Cruz')).getByRole('button', { name: /Record payment/ }))
  fireEvent.change(screen.getByLabelText('Printed receipt number'), { target: { value: 'RB-001' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
  expect((await screen.findByRole('alert')).textContent).toBe('A receipt has already been issued.')
})

it.each(['/documents', '/admin/documents/queue'])('never shows a failure of %s as no payments', async (url) => {
  failing = [url]
  mount()
  expect((await screen.findByRole('alert')).textContent).toContain('Payments could not be loaded')
  expect(screen.queryByText('No payments yet')).toBeNull()
  expect(screen.getByText('still to collect').nextSibling.textContent).toBe('–')
})
