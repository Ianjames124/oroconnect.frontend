import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ResidentImportHistory from './ResidentImportHistory.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

const entry = (id, more) => ({ id, reference: `IMP-20260101-ABCDEFG${id}`, saved_at: '2026-01-01T17:03:00.000Z', administrator: 'Admin One', source: 'website', status: 'completed', file_name: 'purok 1.xlsx', file_format: 'xlsx', imported: 12, existing: 3, skipped: 1, excluded: 0, held: 0, corrected: 2, confirmed: 0, records: [[101, 112]], ...more })
const OLD = entry('2', { reference: null, administrator: null, source: 'command line', file_name: null, file_format: null, excluded: null, corrected: null })
beforeEach(() => { api.get.mockReset(); api.post.mockReset(); api.post.mockResolvedValue({ data: { success: true, data: { imports: [entry('1'), OLD], total: 12 } } }) })
afterEach(cleanup)
const page = () => render(<MemoryRouter><ResidentImportHistory /></MemoryRouter>)
const asked = () => api.post.mock.calls.at(-1)[1]

it('shows what was recorded in Philippine time, and says what was not', async () => {
  page()
  expect((await screen.findAllByText(/Jan 2.*1:03 AM/)).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /^Open import/ }))
  const drawer = await screen.findByRole('dialog')
  expect(within(drawer).getAllByText('Not recorded').length).toBe(5)
  expect(within(drawer).queryByRole('button', { name: 'Download result' })).toBeNull()
  expect(within(drawer).queryByRole('button', { name: /undo|delete/i })).toBeNull()
})

it('searches, filters by date and turns pages on the server', async () => {
  page()
  await screen.findByText('purok 1.xlsx')
  fireEvent.click(screen.getByRole('button', { name: /next/i }))
  await waitFor(() => expect(asked().page).toBe(2))
  fireEvent.change(screen.getByLabelText('Search reference, administrator or file'), { target: { value: ' purok ' } })
  await waitFor(() => expect(asked()).toEqual({ search: 'purok', page: 1, page_size: 10 }))
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } })
  await waitFor(() => expect(asked().from).toBe('2026-01-01'))
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
  await waitFor(() => expect(asked()).toEqual({ search: '', page: 1, page_size: 10 }))
})
