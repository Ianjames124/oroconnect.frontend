import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import api from '../api/axios.js'
import AdminPageArea from '../router/AdminPageArea.jsx'
import AdminShell from './AdminShell.jsx'
import { useIntent } from './intent.js'
import { useShell } from './shell.js'

const { auth } = vi.hoisted(() => ({ auth: { user: { id: 1, role: 'admin', name: 'Synthetic Admin' }, clearAuthenticatedUser: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => auth }))

const ok = (data) => ({ data: { success: true, data } })
let answers
const answer = (url, config) => {
  const value = answers[url]
  if (value instanceof Error) return Promise.reject(value)
  return Promise.resolve(typeof value === 'function' ? value(config) : value)
}
const undo = vi.fn()
function Page({ name }) {
  const intent = useIntent()
  const { toast } = useShell()
  return <><h1>{name} page</h1><output data-testid="intent">{JSON.stringify(intent)}</output><button type="button" onClick={() => toast('Moved to In progress', { undo })}>Move</button></>
}
function Where() { return <output data-testid="path">{useLocation().pathname}</output> }
const mount = (path = '/dashboard') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route element={<AdminShell />}><Route element={<AdminPageArea />}>
        {['dashboard', 'documents', 'residents', 'appointments', 'announcements'].map((name) => <Route key={name} path={name} element={<Page name={name} />} />)}
      </Route></Route>
      <Route path="*" element={<p>Outside</p>} />
    </Routes>
    <Where />
  </MemoryRouter>,
)
const rail = () => screen.getByRole('navigation', { name: 'Main' })

beforeEach(() => {
  window.localStorage.clear()
  document.title = 'Public title'
  auth.clearAuthenticatedUser.mockReset()
  api.get.mockReset().mockImplementation(answer)
  api.post.mockReset().mockResolvedValue(ok({}))
  answers = {
    '/health': { data: { ok: true } },
    '/admin/alerts': ok({ alerts: [], unread_count: 0, snapshot: 'a'.repeat(64) }),
    '/admin/documents/queue': ok({ counts: { queue: 6 }, requests: [] }),
    '/documents': ok({ total: 4, items: [
      { id: 1, amount_centavos: 5000, receipt_number: null },
      { id: 2, amount_centavos: 5000, receipt_number: 'OR-1' },
      { id: 3, amount_centavos: 0, receipt_number: null },
      { id: 4, amount_centavos: null, receipt_number: null },
    ] }),
    '/face/queue': ok({ items: [], total: 5 }),
    '/appointments': ok({ items: [], total: 0 }),
    '/complaints': ok({ items: [], total: 3 }),
    '/residents': ok({ residents: [], total: 0 }),
  }
})

it('shows what is waiting: open requests plus unpaid papers, IDs and new complaints', async () => {
  mount()
  expect(await within(rail()).findByRole('link', { name: 'Documents, 7 waiting' })).toBeTruthy()
  expect(within(rail()).getByRole('link', { name: 'Residents, 5 waiting' })).toBeTruthy()
  expect(within(rail()).getByRole('link', { name: 'Complaints, 3 waiting' })).toBeTruthy()
  expect(within(rail()).getByRole('link', { name: 'Today' }).getAttribute('aria-current')).toBe('page')
})

it('shows no number, rather than zero, when a count fails, and keeps the others', async () => {
  answers['/face/queue'] = new Error('synthetic failure')
  mount('/residents')
  await within(rail()).findByRole('link', { name: 'Complaints, 3 waiting' })
  expect(within(rail()).getByRole('link', { name: 'Residents' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'ID verification' }).textContent).toBe('ID verification')
})

it('reports the real server state and recovers after Try again', async () => {
  answers['/health'] = new Error('Network Error')
  mount()
  const banner = (await screen.findByText('Can’t reach the server.')).closest('[role="alert"]')
  expect(screen.queryByText('Server is working')).toBeNull()
  answers['/health'] = { data: { ok: true } }
  fireEvent.click(within(banner).getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Server is working')).toBeTruthy()
  expect(screen.queryByText('Can’t reach the server.')).toBeNull()
})

it('tells a database problem apart from an unreachable server', async () => {
  answers['/health'] = Object.assign(new Error('503'), { response: { status: 503, data: { ok: false } } })
  mount()
  expect(await screen.findByText('The database is not answering.')).toBeTruthy()
  expect(screen.queryByText('Server is working')).toBeNull()
})

it('opens search with Ctrl K, finds people, and takes the name to the masterlist', async () => {
  answers['/residents'] = (config) => ok({ residents: config.params.search === 'sarte' ? [{ id: 9, display_name: 'Analyn Sarte', purok: '4' }] : [], total: 1 })
  mount()
  await act(async () => {})
  fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
  const box = screen.getByRole('combobox', { name: 'Search' })
  fireEvent.change(box, { target: { value: 'sarte' } })
  const option = await screen.findByRole('option', { name: /Analyn Sarte/ })
  expect(option.getAttribute('aria-selected')).toBe('true')
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(await screen.findByText('residents page')).toBeTruthy()
  expect(screen.getByTestId('intent').textContent).toBe('{"q":"Analyn Sarte","resident":{"id":9,"display_name":"Analyn Sarte","purok":"4"}}')
  expect(screen.queryByRole('combobox')).toBeNull()
})

it('says which part of a search failed instead of "No results"', async () => {
  answers['/residents'] = new Error('synthetic failure')
  mount()
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: /Search residents/ }))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzzz' } })
  expect((await screen.findByText(/Could not search residents/)).getAttribute('role')).toBe('alert')
  expect(screen.queryByText('No results')).toBeNull()
  answers['/residents'] = ok({ residents: [], total: 0 })
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('No results')).toBeTruthy()
})

it('starts a page afresh for a New action, also while already on that page', async () => {
  mount('/documents')
  await act(async () => {})
  expect(screen.getByTestId('intent').textContent).toBe('null')
  fireEvent.click(screen.getByRole('button', { name: 'New' }))
  fireEvent.click(screen.getByRole('button', { name: 'Walk-in request' }))
  expect(screen.getByTestId('path').textContent).toBe('/documents')
  expect(screen.getByTestId('intent').textContent).toBe('{"open":"new"}')
})

it('closes a menu with Escape and gives focus back', async () => {
  mount()
  await act(async () => {})
  const button = screen.getByRole('button', { name: 'New' })
  fireEvent.click(button)
  expect(document.activeElement.textContent).toBe('Walk-in request')
  fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
  expect(document.activeElement.textContent).toBe('Book a visit')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('button', { name: 'Walk-in request' })).toBeNull()
  expect(document.activeElement).toBe(button)
})

it('signs out through the server and returns to sign-in, even if the server fails', async () => {
  api.post.mockRejectedValue(new Error('synthetic failure'))
  mount()
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Synthetic Admin, account' }))
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/login'))
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/logout')
  expect(auth.clearAuthenticatedUser).toHaveBeenCalledOnce()
})

it('keeps the theme and page title to the admin area', async () => {
  const view = mount('/documents')
  await act(async () => {})
  expect(document.title).toBe('Request board | OroConnect admin')
  fireEvent.click(screen.getByRole('button', { name: 'Synthetic Admin, account' }))
  fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
  expect(view.container.querySelector('.admin-shell').dataset.theme).toBe('dark')
  expect(document.documentElement.getAttribute('data-theme')).toBeNull()
  expect(document.body.className).toBe('')
  view.unmount()
  expect(document.title).toBe('Public title')
})

it('lists every page in the More sheet', async () => {
  mount()
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  const sheet = screen.getByRole('dialog', { name: 'All pages' })
  expect(within(sheet).getAllByRole('link')).toHaveLength(19)
  fireEvent.click(within(sheet).getByRole('link', { name: 'Calendar' }))
  expect(await screen.findByText('appointments page')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('undoes from a toast once', async () => {
  mount()
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))
  expect(screen.getByText('Moved to In progress')).toBeTruthy()
  // jsdom has no popover support and counts the toast as hidden.
  fireEvent.click(screen.getByRole('button', { name: 'Undo', hidden: true }))
  expect(undo).toHaveBeenCalledOnce()
  expect(screen.queryByText('Moved to In progress')).toBeNull()
})
