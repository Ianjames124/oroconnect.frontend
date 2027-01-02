/**
 * Cloudflare Pages only: passes https://<website>/api/... on to the OroConnect API.
 *
 * The sign-in cookie then belongs to the website's own address. Browsers that block cookies between unrelated
 * sites would otherwise drop it, and sign-in stops with "Request security bootstrap required."
 * The API still makes every decision about sign-in, permissions and the security token.
 */
const API = 'https://oro-site.onrender.com'
const PREFIX = '/api'

export async function onRequest({ request }) {
  const { pathname, search } = new URL(request.url)
  if (!pathname.startsWith(`${PREFIX}/`)) return new Response('Not found', { status: 404 })

  // `manual`: a redirect is for the browser to follow, never for this function.
  const forwarded = new Request(API + pathname.slice(PREFIX.length) + search, new Request(request, { redirect: 'manual' }))
  try {
    // Returned untouched, so cookies, files and the live-update connection pass through as they are.
    return await fetch(forwarded)
  } catch {
    return Response.json(
      { success: false, message: 'The OroConnect service could not be reached. Please try again.', data: null },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
