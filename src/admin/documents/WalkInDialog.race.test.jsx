import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import api from '../../api/axios.js'
import WalkInDialog from './WalkInDialog.jsx'

vi.mock('../../api/axios.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const other = { value: 'other', label: 'Other (Specify)', custom: true }
const types = [
  { id: 1, name: 'Barangay Business Clearance', is_active: 1, fee_centavos: 15000, purpose_options: [{ value: 'new_business_registration', label: 'New Business Registration' }, other], purposes_provisional: true },
  { id: 2, name: 'Barangay Certification', is_active: 1, fee_centavos: 7000, purpose_options: [{ value: 'employment_requirement', label: 'Employment Requirement' }, other], purposes_provisional: true },
  { id: 3, name: 'Certificate of Indigency', is_active: 1, fee_centavos: 0, purpose_options: [{ value: 'medical_assistance', label: 'Medical Assistance' }, other], purposes_provisional: true },
]
const resident = { id: 10, display_name: 'Synthetic Resident', purok: '4', house_no: '12', birthdate: '1990-01-01', masterlist_status: 'active' }
const created = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockImplementation(async (url) => ({ data: { success: true, data: url === '/residents' ? { residents: [resident] } : { document_types: types } } }))
})
async function mount() {
  render(<WalkInDialog onClose={vi.fn()} onCreated={created} />)
  await screen.findByRole('button', { name: 'Certification, ₱70' })
}
async function choose() {
  const input = screen.getByRole('combobox', { name: 'Resident' })
  fireEvent.change(input, { target: { value: 'synth' } })
  await screen.findByRole('option', { name: /Synthetic Resident/ })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input.value).toBe('Synthetic Resident')
}
const create = () => fireEvent.click(screen.getByRole('button', { name: 'Create request' }))

it('finds residents on the server, clears the purpose with the document, and sends the purpose code', async () => {
  api.post.mockResolvedValue({ data: { success: true, data: {} } })
  await mount()
  await choose()
  expect(api.get).toHaveBeenCalledWith('/residents', expect.objectContaining({ params: { search: 'synth', masterlist_status: 'active', page_size: 8 } }))
  fireEvent.click(screen.getByRole('button', { name: 'Certification, ₱70' }))
  fireEvent.change(screen.getByLabelText('Purpose'), { target: { value: 'employment_requirement' } })
  expect(screen.getByText(/not yet confirmed by the barangay/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Indigency, Free' }))
  expect(screen.getByLabelText('Purpose').value).toBe('')
  fireEvent.change(screen.getByLabelText('Purpose'), { target: { value: 'medical_assistance' } })
  const paper = screen.getByRole('region', { name: 'Preview of the Certificate of Indigency' }).textContent
  expect(paper).toContain('Synthetic Resident')
  expect(paper).toContain('Medical Assistance')
  expect(paper).toContain('indigent family')
  create()
  await waitFor(() => expect(created).toHaveBeenCalled())
  const body = api.post.mock.calls[0][1]
  expect(body).toMatchObject({ resident_id: 10, document_type_id: 3, purpose_code: 'medical_assistance' })
  expect(body.purpose).toBeUndefined()
  expect(body.business_name).toBeUndefined()
})

it('needs a resident from the list and the text of another purpose, and sends the form once', async () => {
  let finish
  api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
  await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Certification, ₱70' }))
  fireEvent.change(screen.getByLabelText('Purpose'), { target: { value: 'other' } })
  create()
  expect(screen.getByText('Choose a resident from the list.')).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Write the purpose' }).getAttribute('aria-invalid')).toBe('true')
  expect(api.post).not.toHaveBeenCalled()
  await choose()
  fireEvent.change(screen.getByRole('textbox', { name: 'Write the purpose' }), { target: { value: 'Synthetic custom purpose' } })
  const form = document.getElementById('adm-walkin')
  fireEvent.submit(form)
  fireEvent.submit(form)
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
  expect(api.post.mock.calls[0][1]).toMatchObject({ purpose_code: 'other', custom_purpose: 'Synthetic custom purpose' })
  finish({ data: { success: true } })
  await waitFor(() => expect(created).toHaveBeenCalledTimes(1))
})

it('asks for the business details of a clearance, and keeps the same key when it is sent again after a failure', async () => {
  api.post.mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValue({ data: { success: true } })
  await mount()
  await choose()
  fireEvent.change(screen.getByLabelText('Purpose'), { target: { value: 'new_business_registration' } })
  create()
  expect(screen.getAllByText('This is printed on the clearance.')).toHaveLength(4)
  for (const name of ['Business name', 'Business location', 'Owner or manager', 'Postal address']) fireEvent.change(screen.getByRole('textbox', { name }), { target: { value: `Synthetic ${name}` } })
  fireEvent.click(screen.getByRole('button', { name: 'Renewal' }))
  create()
  expect(await screen.findByText('Connection lost')).toBeTruthy()
  create()
  await waitFor(() => expect(created).toHaveBeenCalled())
  const [first, second] = api.post.mock.calls.map(([, body]) => body)
  expect(first).toMatchObject({ application_type: 'renewal', business_name: 'Synthetic Business name', postal_address: 'Synthetic Postal address' })
  expect(second.request_key).toBe(first.request_key)
})
