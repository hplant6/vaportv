import { describe, expect, it } from 'vitest'
import { addressFor, SEARCH_URL, shortAddress } from './browserAddress'

describe('addressFor', () => {
  it('goes to addresses', () => {
    expect(addressFor('wikipedia.org')).toBe('https://wikipedia.org')
    expect(addressFor(' en.wikipedia.org/wiki/Kodi ')).toBe('https://en.wikipedia.org/wiki/Kodi')
    expect(addressFor('http://192.168.1.38:8096')).toBe('http://192.168.1.38:8096')
    expect(addressFor('192.168.1.38:8096')).toBe('https://192.168.1.38:8096')
    expect(addressFor('localhost:3000')).toBe('https://localhost:3000')
  })

  it('searches for anything else', () => {
    expect(addressFor('best snes games')).toBe(`${SEARCH_URL}best%20snes%20games`)
    expect(addressFor('kodi')).toBe(`${SEARCH_URL}kodi`)
    expect(addressFor('what is 3.5')).toBe(`${SEARCH_URL}what%20is%203.5`)
    expect(addressFor('   ')).toBe('')
  })
})

describe('shortAddress', () => {
  it('shows the site and path', () => {
    expect(shortAddress('https://www.reddit.com/')).toBe('reddit.com')
    expect(shortAddress('https://en.wikipedia.org/wiki/Kodi')).toBe('en.wikipedia.org/wiki/Kodi')
    expect(shortAddress('not a url')).toBe('not a url')
  })
})
