/** Lists: loading, error, empty, no match, table and paging. */
import { Button, IconButton } from './parts.jsx'

function Mayon() {
  return (
    <svg className="adm-art" viewBox="0 0 150 84" aria-hidden="true">
      <path d="M8 78C44 70 60 38 72 14l6-4 6 4c12 24 26 56 60 64z" fill="var(--line)" />
      <path d="M84 14c12 24 26 56 60 64H92c4-22-2-46-8-64z" fill="var(--soft)" />
      <circle cx="118" cy="22" r="11" fill="var(--gold)" />
      <path d="M0 79h150" stroke="var(--mut)" strokeWidth="2" />
    </svg>
  )
}

export function EmptyState({ title, children, action }) {
  return <div className="adm-state"><Mayon /><b>{title}</b>{children ? <p>{children}</p> : null}{action}</div>
}

/** What failed, in words, and a way to try again. Never shown together with "nothing here". */
export function ErrorState({ what, message, onRetry }) {
  return (
    <div className="adm-state" role="alert">
      <b>{what} could not be loaded</b>
      <p>{message || 'The server did not answer. Check the internet connection, then try again.'}</p>
      {onRetry ? <Button variant="soft" icon="undo" onClick={onRetry}>Try again</Button> : null}
    </div>
  )
}

export function Loading({ what, rows = 6 }) {
  return (
    <div role="status">
      <span className="adm-sr">Loading {what}…</span>
      <div className="adm-skel" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <i key={i} style={{ '--w': `${72 - ((i * 17) % 34)}%` }} />)}</div>
    </div>
  )
}

/**
 * Chooses the one state a list is in. An error always wins, so it can never look like zero records.
 * `filtered`: a search or filter is on, so "nothing" means "no match".
 */
export function ListState({ what, loading, error, count, filtered, onRetry, onClear, empty, children }) {
  if (error) return <ErrorState what={what} message={error} onRetry={onRetry} />
  if (loading) return <Loading what={what.toLowerCase()} />
  if (count === 0 && filtered) {
    return <EmptyState title="Nothing matches" action={onClear ? <Button variant="soft" onClick={onClear}>Clear filters</Button> : null}>Try a shorter search or clear the filters.</EmptyState>
  }
  if (count === 0) return empty
  return children
}

/** `columns`: [{ key, title, cell(row), end }]. Rows open through a real button in the first cell. */
export function DataTable({ caption, columns, rows, rowKey = 'id', onOpen, openLabel }) {
  return (
    <table className="adm-tb">
      <caption className="adm-sr">{caption}</caption>
      <thead><tr>{columns.map((column) => <th key={column.key} scope="col" data-end={column.end || undefined}>{column.title}</th>)}</tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[rowKey]} data-open={onOpen ? '' : undefined}
            onClick={onOpen ? (event) => { if (!event.target.closest('button, a, input, select, label')) onOpen(row) } : undefined}>
            {columns.map((column, index) => (
              <td key={column.key} data-end={column.end || undefined}>
                {index === 0 && onOpen
                  ? <button type="button" className="adm-rowbtn" aria-label={openLabel?.(row)} onClick={() => onOpen(row)}>{column.cell(row)}</button>
                  : column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (!total) return null
  return (
    <nav className="adm-pager" aria-label="Pages">
      <span role="status">{(page - 1) * pageSize + 1} to {Math.min(total, page * pageSize)} of {total.toLocaleString()}</span>
      <span className="adm-row">
        <IconButton icon="left" label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        <IconButton icon="right" label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} />
      </span>
    </nav>
  )
}
