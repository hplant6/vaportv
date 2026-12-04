import { describe, expect, it } from 'vitest'
import { asksForPassword } from './terminalText'

describe('asksForPassword', () => {
  it('knows password prompts', () => {
    expect(asksForPassword('[sudo] password for deck: ')).toBe(true)
    expect(asksForPassword('deck@192.168.1.38\'s password:')).toBe(true)
    expect(asksForPassword('Enter passphrase for key \'/home/deck/.ssh/id_ed25519\': ')).toBe(true)
    expect(asksForPassword('New password: ')).toBe(true)
  })

  it('leaves everything else', () => {
    expect(asksForPassword('(deck@steamdeck ~)$ ')).toBe(false)
    expect(asksForPassword('passwd: password updated successfully')).toBe(false)
    expect(asksForPassword('')).toBe(false)
  })
})
