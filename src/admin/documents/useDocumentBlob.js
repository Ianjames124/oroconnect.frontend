import { useLayoutEffect, useRef, useState } from 'react'
import api from '../../api/axios.js'
import { fileProblem } from '../../admin-ui/serverData.js'

function releaseDocument(resource) {
  resource.generation += 1
  resource.controller?.abort()
  resource.controller = null
  if (resource.url) URL.revokeObjectURL(resource.url)
  resource.url = ''
}

// A mounted selection owns its requests and object URLs. Cancellation saves work;
// generation checks also protect against responses that arrive despite abort.
export function useDocumentBlob(endpoint, defaultType, fallback) {
  const [state, setState] = useState({ url: '', error: '', loading: false })
  const resource = useRef({ active: false, generation: 0, controller: null, url: '' })

  useLayoutEffect(() => {
    const current = resource.current
    current.active = true
    return () => {
      current.active = false
      releaseDocument(current)
    }
  }, [])

  const clear = () => {
    releaseDocument(resource.current)
    setState({ url: '', error: '', loading: false })
  }

  const generate = async () => {
    const current = resource.current
    if (!current.active) return
    releaseDocument(current)
    const generation = current.generation
    const controller = new AbortController()
    current.controller = controller
    const isCurrent = () => current.active && current.generation === generation
    setState({ url: '', error: '', loading: true })
    try {
      const response = await api.get(endpoint, { responseType: 'blob', signal: controller.signal })
      if (!isCurrent()) return
      const contentType = String(response.headers?.['content-type'] || defaultType).split(';')[0].trim()
      const url = URL.createObjectURL(new Blob([response.data], { type: contentType || defaultType }))
      if (!isCurrent()) {
        URL.revokeObjectURL(url)
        return
      }
      current.url = url
      setState({ url, error: '', loading: false })
      return url
    } catch (err) {
      if (!isCurrent()) return
      const message = await fileProblem(err, fallback)
      if (isCurrent()) setState({ url: '', error: message, loading: false })
    } finally {
      if (isCurrent()) {
        current.controller = null
        setState((value) => ({ ...value, loading: false }))
      }
    }
  }

  const owns = (url) => Boolean(url) && resource.current.active && resource.current.url === url
  return { ...state, clear, generate, owns }
}
