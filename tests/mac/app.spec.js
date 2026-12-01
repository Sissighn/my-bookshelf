import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test } from '@playwright/test'
import { importFile } from '../fixtures/browser.js'
import { backup } from '../fixtures/library.js'

test.skip(process.platform !== 'darwin', 'Builds and launches the signed macOS app')

test('packages an offline shelf and a working Google callback and keeps data after relaunch', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'bookshelf-app-test-'))
  const profile = join(directory, 'profile')
  const portFile = join(profile, 'DevToolsActivePort')
  const executable = join(directory, `My Bookshelf-darwin-${process.arch}`, 'My Bookshelf.app', 'Contents', 'MacOS', 'My Bookshelf')
  let child
  let browser

  async function launch() {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    child = spawn(executable, [`--user-data-dir=${profile}`, '--remote-debugging-port=0'], { env, stdio: ['ignore', 'ignore', 'pipe'] })
    let port
    let errors = ''
    child.stderr.on('data', (data) => { errors += data })
    await expect.poll(async () => {
      if (child.exitCode !== null) throw new Error(`Mac app exited during launch. ${errors}`)
      try {
        port = (await readFile(portFile, 'utf8')).split('\n')[0]
        return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok
      } catch {
        return false
      }
    }, { timeout: 12000 }).toBe(true)
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`)
    const [context] = browser.contexts()
    await context.route('https://**/*', (route) => route.abort())
    const page = context.pages()[0] ?? await context.waitForEvent('page')
    await expect(page).toHaveURL('bookshelf://app/')
    return page
  }

  async function close() {
    if (child?.exitCode === null && !child.signalCode) {
      const closed = once(child, 'exit')
      child.kill()
      await closed
    }
    await browser?.close().catch(() => {})
    await rm(portFile, { force: true })
  }

  try {
    execFileSync(process.execPath, ['scripts/build-mac.mjs'], {
      env: { ...process.env, BOOKSHELF_MAC_OUTPUT_DIR: directory, VITE_SUPABASE_URL: 'https://bookshelf-test.invalid',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_testing', VITE_TURNSTILE_SITE_KEY: '' },
    })
    let page = await launch()
    await expect(page.getByRole('heading', { name: 'My bookshelf' })).toBeVisible()
    expect(await page.evaluate(() => isSecureContext && typeof require === 'undefined' && typeof process === 'undefined')).toBe(true)
    expect(await page.evaluate(async () => {
      await document.fonts.ready
      return [...document.fonts].some((font) => font.family.includes('Cormorant') && font.status === 'loaded')
    })).toBe(true)

    const callback = await page.evaluate(() => window.bookshelfDesktop.prepareGoogleSignIn())
    expect(new URL(callback).hostname).toBe('127.0.0.1')
    expect((await fetch(callback)).status).toBe(404)
    await page.evaluate((url) => window.bookshelfDesktop.cancelGoogleSignIn(url), callback)
    await expect(fetch(callback)).rejects.toThrow()
    await page.getByRole('button', { name: 'Sign in to sync' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.getByRole('button', { name: 'Use this Mac without syncing' }).click()

    await expect(page.getByRole('button', { name: 'Add book' })).toBeVisible()
    await importFile(page, 'shelf.json', backup())
    await expect(page.locator('[data-shelf-item="101"]')).toBeVisible()
    await page.getByRole('button', { name: 'Piranesi by Susanna Clarke' }).click()
    await page.getByRole('button', { name: 'Show cover on shelf' }).click()
    await expect(page.locator('[data-shelf-item="101"]')).toHaveAttribute('data-book-facing', 'cover')
    await page.getByRole('button', { name: 'Deco', exact: true }).click()
    const lamp = page.getByRole('button', { name: 'Tiffany lamp', exact: true })
    await expect.poll(() => lamp.locator('img').evaluate((image) => image.naturalWidth)).toBeGreaterThan(1)
    await close()
    page = await launch()
    await expect(page.locator('[data-shelf-item="101"]')).toHaveAttribute('data-book-facing', 'cover')
    await expect(page.locator('[data-shelf-item="202"]')).toHaveAttribute('data-book-facing', 'spine')
  } finally {
    await close()
    await rm(directory, { recursive: true, force: true })
  }
})
