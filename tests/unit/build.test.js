import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from 'vitest'

const run = promisify(execFile)
const build = (directory, env) => run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', directory, '--emptyOutDir'], {
  env: { ...process.env, VITE_SUPABASE_URL: 'https://bookshelf-test.invalid', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_testing', VITE_TURNSTILE_SITE_KEY: '', ...env },
})

test('builds a PWA with an exact CSP hash, app icons and deployment headers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'bookshelf-web-test-'))
  try {
    await build(directory)
    const html = await readFile(join(directory, 'index.html'), 'utf8')
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
    const themeHash = createHash('sha256').update(script).digest('base64')
    expect(html).toContain(`sha256-${themeHash}`)
    expect(html).toContain('https://bookshelf-test.invalid')
    expect(html).toContain('manifest.webmanifest')
    const manifest = JSON.parse(await readFile(join(directory, 'manifest.webmanifest'), 'utf8'))
    expect(manifest).toMatchObject({ start_url: './', scope: './', display: 'standalone' })
    for (const { src } of manifest.icons) {
      const file = await readFile(join(directory, src))
      expect(file.subarray(1, 4).toString()).toBe('PNG')
    }
    const headers = await readFile(join(directory, '_headers'), 'utf8')
    expect(headers).toContain("frame-ancestors 'none'")
    expect(headers).toContain('Referrer-Policy: no-referrer')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}, 20000)

test('blocks server credentials in frontend builds', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'bookshelf-secret-test-'))
  try {
    await expect(build(directory, { VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_synthetic' }))
      .rejects.toThrow('Only public credentials can be configured')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
