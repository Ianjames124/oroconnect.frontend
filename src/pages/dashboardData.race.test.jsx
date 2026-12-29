import { describe, expect, it } from 'vitest'
import { fetchAllPages } from './dashboardData.js'

describe('fetchAllPages', () => {
  const pageApi = (total) => {
    const calls = []
    return {
      calls,
      get: async (path, { params }) => {
        calls.push(params.page)
        const start = (params.page - 1) * params.page_size
        const items = Array.from({ length: Math.max(0, Math.min(params.page_size, total - start)) }, (_, i) => ({ id: start + i + 1 }))
        return { data: { success: true, data: { items, total } } }
      },
    }
  }

  it('walks every page so totals beyond 100 are complete', async () => {
    const api = pageApi(250)
    const result = await fetchAllPages(api, '/complaints')
    expect(result.data.data.items).toHaveLength(250)
    expect(result.data.data.total).toBe(250)
    expect(api.calls).toEqual([1, 2, 3])
  })

  it('stops after one page when everything fits', async () => {
    const api = pageApi(40)
    const result = await fetchAllPages(api, '/documents')
    expect(result.data.data.items).toHaveLength(40)
    expect(api.calls).toEqual([1])
  })

  it('returns the first failing response unchanged', async () => {
    const failed = { data: { success: false, message: 'nope' } }
    const result = await fetchAllPages({ get: async () => failed }, '/appointments')
    expect(result).toBe(failed)
  })
})
