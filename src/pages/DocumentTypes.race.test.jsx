import { beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import api from '../api/axios.js'
import { ShellContext } from '../admin-ui/shell.js'
import DocumentTypes from './DocumentTypes.jsx'

vi.mock('../api/axios.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const supported = ['Barangay Business Clearance', 'Barangay Certification', 'Certificate of Indigency']
const toast = vi.fn()
let types
beforeEach(() => {
  vi.clearAllMocks()
  types = [
    { id: 11, name: supported[0], description: 'Business description', is_active: 1, fee_centavos: 15000, fee_policy_ref: 'ORD-2024-01' },
    { id: 12, name: supported[1], description: 'Certification description', is_active: 0, fee_centavos: null, fee_policy_ref: null },
    { id: 70, name: 'Barangay Clearance', description: 'Legacy description', is_active: 1, fee_centavos: 0, fee_policy_ref: null },
  ]
  api.get.mockImplementation(async () => ({ data: { success: true, data: { document_types: types, supported_services: supported } } }))
  api.post.mockResolvedValue({ data: { success: true } })
})
async function mount() {
  render(<ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><DocumentTypes /></ShellContext.Provider>)
  await screen.findByText('Business description')
}
const card = (name) => within(screen.getByRole('region', { name }))
const type = (name, value) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })
const press = (name) => fireEvent.click(screen.getByRole('button', { name }))

it('tells a fee, free and not set apart, and keeps older types readable', async () => {
  await mount()
  expect(card(supported[0]).getByText('₱150')).toBeTruthy()
  expect(card(supported[0]).getByText('Under ORD-2024-01')).toBeTruthy()
  expect(card(supported[1]).getByText('Not set')).toBeTruthy()
  expect(card(supported[1]).getByText('Hidden from residents')).toBeTruthy()
  const older = within(screen.getByText('Legacy description').closest('tr'))
  expect(older.getByText('Free')).toBeTruthy()
  expect(older.getByText('Active')).toBeTruthy()
})

it('saves only the description when the fee is unchanged', async () => {
  await mount()
  press(`Edit ${supported[0]}`)
  expect(screen.queryByRole('textbox', { name: 'Policy reference' })).toBeNull()
  type('Description', 'Updated description')
  press('Save changes')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/document-type/update', { id: 11, description: 'Updated description' })
})

it('needs a policy reference for a new fee, and saves centavos exactly', async () => {
  await mount()
  press(`Edit ${supported[0]}`)
  type('Fee in pesos', '-5')
  press('Save changes')
  expect(screen.getByText('Enter an amount such as 0, 70 or 70.50.')).toBeTruthy()
  type('Fee in pesos', '75.10')
  press('Save changes')
  expect(screen.getByText('A new fee needs its policy reference.')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  type('Policy reference', 'ORD-2024-03')
  press('Save changes')
  await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/document-type/fee', { document_type: supported[0], amount_centavos: 7510, policy_ref: 'ORD-2024-03' }))
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
})

it('adds a supported document that is missing, and edits an older description', async () => {
  await mount()
  fireEvent.click(card(supported[2]).getByRole('button', { name: 'Add document' }))
  type('Description', 'Indigency description')
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add document' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/document-type/create', { name: supported[2], description: 'Indigency description' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  press('Edit Barangay Clearance')
  type('Description', 'Historical description')
  press('Save changes')
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/document-type/update', { id: 70, description: 'Historical description' }))
})

it('turns a document off with an undo that turns it on again', async () => {
  await mount()
  fireEvent.click(screen.getByRole('switch', { name: `Open for new requests: ${supported[0]}` }))
  await waitFor(() => expect(toast).toHaveBeenCalled())
  expect(api.post).toHaveBeenLastCalledWith('/admin/document-type/status', { id: 11, is_active: false })
  await act(async () => toast.mock.calls[0][1].undo())
  expect(api.post).toHaveBeenLastCalledWith('/admin/document-type/status', { id: 11, is_active: true })
})

it('reports a refusal and leaves the switch as the server has it', async () => {
  api.post.mockRejectedValue({ response: { status: 409, data: { message: '2 request(s) for that document are still open.' } } })
  await mount()
  const control = screen.getByRole('switch', { name: `Open for new requests: ${supported[0]}` })
  fireEvent.click(control)
  await waitFor(() => expect(toast).toHaveBeenCalledWith('2 request(s) for that document are still open.', { problem: true }))
  expect(control.getAttribute('aria-checked')).toBe('true')
})

it('shows a failure as a failure', async () => {
  api.get.mockRejectedValue(new Error('Down'))
  render(<DocumentTypes />)
  expect((await screen.findByRole('alert')).textContent).toContain('Document types could not be loaded')
})
