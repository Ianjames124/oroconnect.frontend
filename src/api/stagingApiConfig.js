/**
 * Where the admin dashboard finds the API.
 *
 * The backend is the Node/TypeScript service in backend/, which serves routes
 * directly off its own origin (…/login, …/residents). There is no PHP
 * dispatcher in the path any more, so a configured base URL that still ends in
 * a .php script is refused rather than quietly rewritten: it would point at a
 * backend that no longer exists.
 *
 * The guards that matter are unchanged — HTTPS in production, no loopback, no
 * embedded credentials, no query string or fragment — because the session
 * cookie travels with every request to this origin.
 */
export const STAGING_API_BASE = 'https://oroconnect-staging.test:8443'
export const STAGING_ADMIN_ORIGIN = 'https://oroconnect-staging.test:8444'

/**
 * Development fallback. The API is a separate process on its own port, not a
 * path under the Vite dev server, so this is an absolute origin rather than
 * something derived from the page.
 */
export const DEFAULT_DEV_API_BASE = 'http://localhost:3000'

/** Trailing slashes would produce `…//login` once axios appends a route. */
function normalize(value) {
  return value.replace(/\/+$/, '')
}

export function resolveApiBaseUrl({ mode, configured, pageOrigin, production = mode === 'production' }) {
  const value = typeof configured === 'string' ? configured.trim() : ''

  if (mode === 'staging') {
    if (normalize(value) !== STAGING_API_BASE || pageOrigin !== STAGING_ADMIN_ORIGIN) {
      throw new Error('Staging API or admin origin is missing or not allowlisted.')
    }
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error('Staging API URL must be the exact HTTPS endpoint.')
    }
    return STAGING_API_BASE
  }

  const selected = value || (production ? '' : DEFAULT_DEV_API_BASE)
  let url
  try { url = new URL(selected) } catch {
    throw new Error('An explicit valid VITE_API_BASE_URL is required (public HTTPS in production).')
  }
  if (/\.php(?:\/|$)/i.test(decodeURIComponent(url.pathname))) {
    throw new Error('VITE_API_BASE_URL points at a PHP entry point; the API is now served without one.')
  }
  if (url.username || url.password || selected.includes('?') || selected.includes('#')) {
    throw new Error('API URL must not contain credentials, query or fragment.')
  }
  const host = url.hostname.toLowerCase()
  if (production) {
    const publicHostname = host.includes('.')
      && host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))
      && !/^[\d.]+$/.test(host)
      && !/(?:^|\.)(?:localhost|local|localdomain|lan|home|internal|test|invalid|example)$/.test(host)
      && !/(?:^|\.)example\.(?:com|org|net)$/.test(host)
    if (url.protocol !== 'https:' || !publicHostname) {
      throw new Error('Production requires an explicit public HTTPS VITE_API_BASE_URL.')
    }
  } else {
    const parts = host.split('.').map(Number)
    const privateIpv4 = parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
      && (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
        || (parts[0] === 192 && parts[1] === 168))
    if (url.protocol !== 'http:' || url.port !== '3000' || url.pathname !== '/'
      || (!['localhost', '127.0.0.1', '[::1]'].includes(host) && !privateIpv4)) {
      throw new Error('Development requires a loopback or approved private LAN HTTP origin on port 3000.')
    }
  }
  return normalize(url.href)
}
