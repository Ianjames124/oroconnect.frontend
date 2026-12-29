/** Files that open in a spreadsheet. */

/** A cell that starts like a formula is marked as text, so that a spreadsheet never runs it. */
function cell(value) {
  const text = String(value ?? '')
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export const csv = (rows) => rows.map((row) => row.map(cell).join(',')).join('\r\n')

/** `contents`: text or a Blob. The mark at the start tells Excel that names such as Nuñez are in UTF-8. */
export function saveCsv(name, contents) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', contents], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
