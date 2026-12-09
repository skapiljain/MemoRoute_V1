import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isCurrentRetentionAccount, notifyRevisionCompleted, RETENTION_UPDATED_EVENT, RETENTION_UPDATE_KEY, subscribeToRevisionUpdates } from '../src/lib/retention-updates'

let stored: Map<string, string>
let target: EventTarget
const signalStorage = (key: string, newValue: string | null, oldValue: string | null = null) => {
  target.dispatchEvent(Object.assign(new Event('storage'), { key, newValue, oldValue, storageArea: localStorage }))
}

beforeEach(() => {
  stored = new Map([['memoroute_auth', JSON.stringify({ id: 'user_a', name: 'Fixture learner' })]])
  target = new EventTarget()
  vi.stubGlobal('window', target)
  vi.stubGlobal('localStorage', {
    getItem: vi.fn((key: string) => stored.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { stored.set(key, value) }),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('Completed revision invalidation', () => {
  it('refreshes local listeners and sends an opaque changing nonce to other tabs', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    notifyRevisionCompleted('user_a')
    expect(refresh).toHaveBeenCalledTimes(1)
    const first = stored.get(RETENTION_UPDATE_KEY)
    expect(first).toMatch(/^\d+:0\.\d+$/)
    expect(first).not.toContain('user_a')
    expect(first).not.toContain('Fixture learner')
    notifyRevisionCompleted('user_a')
    expect(stored.get(RETENTION_UPDATE_KEY)).not.toBe(first)
    expect(refresh).toHaveBeenCalledTimes(2)
    cleanup()
  })

  it('ignores a stale sender after account replacement or logout', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    stored.set('memoroute_auth', JSON.stringify({ id: 'user_b' }))
    notifyRevisionCompleted('user_a')
    expect(refresh).not.toHaveBeenCalled()
    expect(stored.has(RETENTION_UPDATE_KEY)).toBe(false)
    stored.delete('memoroute_auth')
    notifyRevisionCompleted('user_a')
    expect(refresh).not.toHaveBeenCalled()
    expect(isCurrentRetentionAccount(undefined)).toBe(false)
    cleanup()
  })

  it('only accepts a new retention signal from storage', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    signalStorage('unrelated', 'x')
    signalStorage(RETENTION_UPDATE_KEY, null, 'old')
    signalStorage(RETENTION_UPDATE_KEY, 'same', 'same')
    expect(refresh).not.toHaveBeenCalled()
    signalStorage(RETENTION_UPDATE_KEY, 'new', 'old')
    expect(refresh).toHaveBeenCalledTimes(1)
    cleanup()
  })

  it('does not refresh a listener belonging to an account that no longer owns storage', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    stored.set('memoroute_auth', JSON.stringify({ id: 'user_b' }))
    signalStorage(RETENTION_UPDATE_KEY, 'new')
    target.dispatchEvent(new Event(RETENTION_UPDATED_EVENT))
    expect(refresh).not.toHaveBeenCalled()
    cleanup()
  })

  it('allows the provider to avoid duplicate local refreshes while receiving other-tab signals', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh, false)
    notifyRevisionCompleted('user_a')
    expect(refresh).not.toHaveBeenCalled()
    signalStorage(RETENTION_UPDATE_KEY, 'other-tab')
    expect(refresh).toHaveBeenCalledTimes(1)
    cleanup()
    signalStorage(RETENTION_UPDATE_KEY, 'after-unmount')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('removes local and storage listeners when unmounted', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    cleanup()
    notifyRevisionCompleted('user_a')
    signalStorage(RETENTION_UPDATE_KEY, 'new')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('keeps local updates working if the optional cross-tab write fails', () => {
    const refresh = vi.fn()
    const cleanup = subscribeToRevisionUpdates('user_a', refresh)
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error('storage unavailable') })
    expect(() => notifyRevisionCompleted('user_a')).not.toThrow()
    expect(refresh).toHaveBeenCalledTimes(1)
    cleanup()
  })

  it('rejects malformed or unreadable account storage without throwing', () => {
    stored.set('memoroute_auth', 'broken json')
    expect(isCurrentRetentionAccount('user_a')).toBe(false)
    vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error('storage unavailable') })
    expect(() => notifyRevisionCompleted('user_a')).not.toThrow()
    expect(isCurrentRetentionAccount('user_a')).toBe(false)
  })
})
