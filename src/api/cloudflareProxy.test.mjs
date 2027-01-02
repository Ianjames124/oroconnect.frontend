import test from 'node:test'
import assert from 'node:assert/strict'
import { onRequest } from '../../functions/api/[[path]].js'

async function through(request, reply) {
  const original = globalThis.fetch
  let seen = null
  globalThis.fetch = async (sent) => { seen = sent; return reply() }
  try { return { response: await onRequest({ request }), seen } } finally { globalThis.fetch = original }
}

test('passes the path, query, method, body, cookie and security token to the API', async () => {
  const { seen } = await through(new Request('https://site.example/api/residents/5?page=2&q=a%20b', {
    method: 'POST', body: '{"a":1}', headers: { Cookie: 'seed=1', 'X-CSRF-Token': 'abc', 'Content-Type': 'application/json' },
  }), () => new Response('ok'))
  assert.equal(seen.url, 'https://oro-site.onrender.com/residents/5?page=2&q=a%20b')
  assert.equal(seen.method, 'POST')
  assert.equal(seen.redirect, 'manual')
  assert.equal(seen.headers.get('cookie'), 'seed=1')
  assert.equal(seen.headers.get('x-csrf-token'), 'abc')
  assert.equal(await seen.text(), '{"a":1}')
})

test('keeps the status and every cookie of the answer', async () => {
  const headers = new Headers()
  headers.append('Set-Cookie', 'a=1; HttpOnly; Secure')
  headers.append('Set-Cookie', 'b=2; HttpOnly; Secure')
  const { response } = await through(new Request('https://site.example/api/login'), () => new Response('no', { status: 403, headers }))
  assert.equal(response.status, 403)
  assert.deepEqual(response.headers.getSetCookie(), ['a=1; HttpOnly; Secure', 'b=2; HttpOnly; Secure'])
})

test('can never be pointed at another address', async () => {
  for (const path of ['/api//evil.example/x', '/api/@evil.example', '/api/../api/https://evil.example', '/api/%2F%2Fevil.example']) {
    const { seen } = await through(new Request(`https://site.example${path}`), () => new Response('ok'))
    assert.equal(new URL(seen.url).origin, 'https://oro-site.onrender.com', path)
  }
  const { response, seen } = await through(new Request('https://site.example/apix'), () => new Response('ok'))
  assert.equal(response.status, 404)
  assert.equal(seen, null)
})

test('answers plainly when the API cannot be reached', async () => {
  const { response } = await through(new Request('https://site.example/api/health'), () => { throw new Error('down') })
  assert.equal(response.status, 502)
  assert.equal((await response.json()).success, false)
})
