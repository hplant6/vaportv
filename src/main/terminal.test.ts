import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: {} }))

const { keepTail } = await import('./terminal')

describe('keepTail', () => {
  it('keeps the newest text within the limit', () => {
    expect(keepTail('abc', 'def', 10)).toBe('abcdef')
    expect(keepTail('abcdef', 'ghij', 5)).toBe('fghij')
    expect(keepTail('', 'x'.repeat(20), 8)).toHaveLength(8)
  })
})
