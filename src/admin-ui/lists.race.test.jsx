import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DataTable, EmptyState, ListState, Pager } from './data.jsx'
import { clockTime, initials, manilaNow, shortDate } from './format.js'
import { ConfirmDialog } from './overlays.jsx'
import { Field, Stats } from './parts.jsx'

const state = (props) => render(
  <ListState what="Residents" loading={false} error="" count={0} filtered={false} empty={<EmptyState title="No residents yet" />} {...props}><p>rows</p></ListState>)

it('never shows a failure as zero records', () => {
  const retry = vi.fn()
  state({ error: 'The server did not answer.', loading: true, onRetry: retry })
  expect(screen.getByRole('alert').textContent).toContain('Residents could not be loaded')
  expect(screen.queryByText('No residents yet')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledOnce()
})

it('tells loading, empty, no match and rows apart', () => {
  const view = state({ loading: true })
  expect(screen.getByRole('status').textContent).toBe('Loading residents…')
  view.unmount()
  const empty = state()
  expect(screen.getByText('No residents yet')).toBeTruthy()
  empty.unmount()
  const none = state({ filtered: true, onClear: vi.fn() })
  expect(screen.getByText('Nothing matches')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy()
  none.unmount()
  state({ count: 2 })
  expect(screen.getByText('rows')).toBeTruthy()
})

it('opens a row once by its button or by pressing the row, but not through another control', () => {
  const open = vi.fn()
  render(<DataTable caption="Residents" rows={[{ id: 1, name: 'Ana' }]} onOpen={open} openLabel={(row) => `Open ${row.name}`}
    columns={[{ key: 'name', title: 'Name', cell: (row) => row.name }, { key: 'more', title: 'Action', cell: () => <button type="button">Other</button> }]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Open Ana' }))
  expect(open).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Other' }))
  expect(open).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Other' }).closest('td'))
  expect(open).toHaveBeenCalledTimes(2)
})

it('pages within its limits', () => {
  const go = vi.fn()
  render(<Pager page={3} pageSize={8} total={20} onPage={go} />)
  expect(screen.getByText('17 to 20 of 20')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Next page' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Previous page' }))
  expect(go).toHaveBeenCalledExactlyOnceWith(2)
})

it('cannot be confirmed twice or closed while saving', () => {
  const confirm = vi.fn(); const close = vi.fn()
  render(<ConfirmDialog title="Send again?" confirm="Send" busy onConfirm={confirm} onClose={close}>Text</ConfirmDialog>)
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
  expect(confirm).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
})

it('ties help and errors to the field, and shows an unknown number as a dash', () => {
  render(<><Field label="Purpose" help="Printed on the paper" error="Required">{(props) => <input {...props} />}</Field><Stats items={[[null, 'waiting'], [0, 'closed']]} /></>)
  const input = screen.getByLabelText('Purpose')
  const texts = input.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent)
  expect(texts).toEqual(['Printed on the paper', 'Required'])
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText('–')).toBeTruthy()
  expect(screen.getByText('0')).toBeTruthy()
})

it('formats names, Manila dates and times', () => {
  expect(initials('Hon. Maria Cruz Santos')).toBe('MS')
  expect(initials('')).toBe('?')
  expect(manilaNow(new Date('2026-12-21T16:30:00Z'))).toEqual({ date: '2026-12-22', time: '00:30' })
  expect(shortDate('2026-12-24')).toBe('Dec 24')
  expect([clockTime('09:00:00'), clockTime('12:30'), clockTime('00:05'), clockTime(null)]).toEqual(['9:00 AM', '12:30 PM', '12:05 AM', ''])
})
