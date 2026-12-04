import { createRequire } from 'node:module'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const source = await readFile(new URL('../../desktop/auth-storage.cjs', import.meta.url), 'utf8')
const require = createRequire(import.meta.url)
const key = 'my-bookshelf:installed-auth'
let directory
let keychain
let storage

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'bookshelf-keychain-test-'))
  keychain = {
    isAsyncEncryptionAvailable: vi.fn().mockResolvedValue(true),
    encryptStringAsync: vi.fn().mockResolvedValue(Buffer.from('test ciphertext')),
    decryptStringAsync: vi.fn().mockResolvedValue({ result: 'test session', shouldReEncrypt: false }),
  }
  const electron = { app: { getPath: () => directory }, safeStorage: keychain }
  const module = { exports: {} }
  runInNewContext(source, { module, require: (name) => name === 'electron' ? electron : require(name) })
  storage = module.exports
})

afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

test('round-trips and removes sessions using encrypted files', async () => {
  await expect(storage.getItem(key)).resolves.toBeNull()
  await storage.setItem(key, 'test session')
  expect(keychain.encryptStringAsync).toHaveBeenCalledWith('test session')
  expect(await readdir(join(directory, 'accounts'))).toEqual(['my-bookshelf-installed-auth'])
  expect(await readFile(join(directory, 'accounts/my-bookshelf-installed-auth'), 'utf8')).toBe('test ciphertext')
  await expect(storage.getItem(key)).resolves.toBe('test session')
  await storage.removeItem(key)
  await expect(storage.getItem(key)).resolves.toBeNull()
})

test('does not save a session when encryption is unavailable and rejects invalid keys or values', async () => {
  keychain.isAsyncEncryptionAvailable.mockResolvedValue(false)
  await expect(storage.setItem(key, 'test session')).rejects.toThrow('macOS Keychain is unavailable')
  await expect(storage.setItem('not-an-auth-key', 'test session')).rejects.toThrow('Invalid auth storage key')
  await expect(storage.setItem(key, {})).rejects.toThrow('Invalid auth value')
  expect(keychain.encryptStringAsync).not.toHaveBeenCalled()
  expect(await readdir(directory)).toEqual([])
})

test('rewrites stored sessions when the keychain requests rotation', async () => {
  await storage.setItem(key, 'test session')
  keychain.decryptStringAsync.mockResolvedValue({ result: 'test session', shouldReEncrypt: true })
  keychain.encryptStringAsync.mockResolvedValue(Buffer.from('rotated ciphertext'))
  await expect(storage.getItem(key)).resolves.toBe('test session')
  expect(await readFile(join(directory, 'accounts/my-bookshelf-installed-auth'), 'utf8')).toBe('rotated ciphertext')
})
