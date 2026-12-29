import { createContext, useContext } from 'react'

/**
 * What the person asked for before arriving on a page, from the New menu or the search:
 * { open: 'new' } opens the page's form, { q: 'Maria' } fills in its search,
 * { request } opens that document request, { resident } that resident (or, with open: 'new',
 * a request for them), { check: 12 } that ID check, { complaint } that complaint, { visit: { id, date } } that visit, { date } the week of a date.
 * AdminPageArea provides it once; it is forgotten on reload and when going back.
 */
export const IntentContext = createContext(null)
export const useIntent = () => useContext(IntentContext)
