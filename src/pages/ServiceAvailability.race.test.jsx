import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import Complaints from './Complaints.jsx'
import Documents from './Documents.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => ({ user: { id: 1, role: 'admin' } }) }))

for (const [Page, empty, unavailable, data] of [
  [Documents, 'No one is waiting.', 'Document requests could not be loaded', { requests: [], counts: { all: 0 }, items: [], total: 0 }],
  [Complaints, 'No complaints', 'Complaints could not be loaded', { items: [], total: 0 }],
]) {
  for (const mode of ['empty', 'malformed', 'offline']) it(`${Page.name} distinguishes ${mode} from successful empty data`, async () => {
    api.get.mockReset(); api.post.mockReset()
    if (mode === 'offline') api.get.mockRejectedValue(new Error('Connection unavailable'))
    else api.get.mockResolvedValue({ data: { success: true, data: mode === 'empty' ? data : { rows: [], total: 0 } } })
    render(<MemoryRouter><Page /></MemoryRouter>)
    if (mode === 'empty') {
      expect(await screen.findByText(empty)).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
    } else {
      expect(await screen.findByText(unavailable)).toBeTruthy()
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(screen.queryByText(empty)).toBeNull()
    }
    expect(api.post).not.toHaveBeenCalled()
  })
}
