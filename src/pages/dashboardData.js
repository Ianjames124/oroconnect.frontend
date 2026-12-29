/**
 * Reads every page of a list endpoint and returns it as one successful envelope,
 * so summary counts cover the whole dataset, not just the first page.
 * A failed page is returned as-is, for the caller to report.
 */
export async function fetchAllPages(api, path, key = 'items') {
  let list = []
  let total = 0
  for (let page = 1; page <= 200; page += 1) {
    const response = await api.get(path, { params: { page, page_size: 100 } })
    const envelope = response?.data
    const chunk = envelope?.data?.[key]
    if (!envelope?.success || !Array.isArray(chunk)) return response
    list = list.concat(chunk)
    total = Number(envelope.data.total ?? list.length)
    if (chunk.length === 0 || list.length >= total) break
  }
  return { data: { success: true, data: { [key]: list, total } } }
}
