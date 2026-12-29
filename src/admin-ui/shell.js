import { createContext, useContext } from 'react'

/** Shared by every admin page: `toast`, `refreshCounts` and `counts`. */
export const ShellContext = createContext({ counts: {}, refreshCounts: () => {}, toast: () => {} })
export const useShell = () => useContext(ShellContext)
