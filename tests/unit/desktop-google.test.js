import { afterEach, expect, test, vi } from 'vitest'
import bridge from '../../desktop/google-auth.cjs'

const origin = 'https://bookshelf-test.invalid'
const open = vi.fn(async () => {})
const focus = vi.fn()
const google = bridge.createGoogleSignIn(origin, open, focus)

function authorize(callback) {
  const query = new URLSearchParams({
    provider: 'google', redirect_to: callback, code_challenge: 'A'.repeat(43), code_challenge_method: 's256',
  })
  return `${origin}/auth/v1/authorize?${query}`
}

afterEach(() => {
  google.cancel()
  open.mockClear()
  focus.mockClear()
})

test('receives one code on a unique loopback callback and closes the server', async () => {
  const callback = await google.prepare()
  expect(callback).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/auth\/callback\/[a-f0-9-]+$/)
  await expect(google.prepare()).rejects.toThrow()
  expect((await fetch(callback)).status).toBe(404)
  const result = google.signIn(authorize(callback))
  expect(open).toHaveBeenCalledOnce()
  expect(new URL(open.mock.calls[0][0]).searchParams.get('redirect_to')).toBe(callback)
  expect((await fetch(new URL('/wrong-path', callback))).status).toBe(404)
  expect((await fetch(callback, { method: 'POST' })).status).toBe(404)
  const response = await fetch(`${callback}?code=only-once`)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.text()).not.toContain('only-once')
  await expect(result).resolves.toBe('only-once')
  expect(focus).toHaveBeenCalledOnce()
  await expect(fetch(callback)).rejects.toThrow()
  expect(await google.prepare()).not.toBe(callback)
})

test('restricts the destination and requires PKCE and the active callback', async () => {
  const callback = await google.prepare()
  const url = authorize(callback)
  for (const invalid of [url.replace(origin, 'https://other.invalid'), url.replace('/authorize', '/other'),
    url.replace('google', 'github'), url.replace('s256', 'plain'), authorize('https://other.invalid')]) {
    expect(() => google.signIn(invalid)).toThrow('Invalid Google sign-in URL')
  }
  expect(open).not.toHaveBeenCalled()
  google.cancel(callback)
  expect(() => google.signIn(url)).toThrow('Google sign-in was not started')
})

test('releases a canceled, failed or browser-rejected attempt for retry', async () => {
  let callback = await google.prepare()
  let rejected = expect(google.signIn(authorize(callback))).rejects.toThrow('interrupted')
  await fetch(`${callback}?error=access_denied`)
  await rejected
  callback = await google.prepare()
  rejected = expect(google.signIn(authorize(callback))).rejects.toThrow('interrupted')
  google.cancel(callback)
  await rejected
  callback = await google.prepare()
  open.mockRejectedValueOnce(new Error('Could not open browser'))
  await expect(google.signIn(authorize(callback))).rejects.toThrow('interrupted')
  await expect(fetch(callback)).rejects.toThrow()
})
