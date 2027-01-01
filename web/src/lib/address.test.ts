// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Canon } from '../api/types'
import { addressOf, CANON_KEY, isUnder, loadCanon, passageAt, passagePath, readable, readableHref, refOf, setCanon, unitAt, unitOfRef } from './address'
import { compareLink, neighbourhoodLink, readLink, unitLink } from './links'
import { loadRecent, RECENT_KEY, visitPassage } from './recent'
import { tourHref } from './tours'

// the text of tests/test_addresses.py: the two halves of the scheme give the same addresses
const CHAPTERS: Record<string, number[]> = { genesis: [5, 4], '1-samuel': [3], psalms: [6, 7, 2], ruth: [4] }
const CANON: Canon = {
  books: Object.entries(CHAPTERS).map(([slug, verses]) => ({ slug, verses })),
  pericopes: [3, 4, 2, 3, 6, 7, 2, 1, 3],
  parashot: [
    { unit_id: 'p:Noach', slug: 'noach' },
    { unit_id: "p:V'Zot HaBerachah", slug: 'vzot-haberachah' },
  ],
}

beforeEach(() => {
  localStorage.clear()
  setCanon(CANON)
})
afterEach(() => setCanon(undefined))

describe('addresses', () => {
  it('gives every unit an address of its own, and reads it back', () => {
    const units = [
      ...Array.from({ length: 31 }, (_, v) => `v:${v}`),
      ...Object.values(CHAPTERS).flatMap((v, b) => v.map((_, c) => `c:${b}:${c + 1}`)),
      ...CANON.pericopes.map((_, i) => `s:${i + 1}`),
      ...CANON.parashot.map((p) => p.unit_id),
    ]
    const found = units.map((u) => addressOf(u)!)
    expect(new Set(found).size).toBe(units.length)
    expect(found.map((a) => unitAt(a.split('/')))).toEqual(units)
    expect(units.map((u) => unitOfRef(refOf(u)))).toEqual(units)
    expect(addressOf('v:12')).toBe('psalms/1/1')
    expect(addressOf('s:2')).toBe('genesis/1/4-2.2')
    expect(addressOf('s:8')).toBe('ruth/1/1-1')
  })

  it('has none for what is no unit', () => {
    for (const id of ['v:31', 'v:x', 'c:0:3', 'c:9:1', 's:0', 's:10', 'p:x', '']) expect(addressOf(id)).toBeUndefined()
    for (const a of ['psalms', 'psalms/4', 'psalms/01', 'psalms/1/7', 'psalms/1/1-2', 'nowhere/1', 'psalms/1/1/1']) expect(unitAt(a.split('/'))).toBeUndefined()
  })

  it('is what the links write, with their parameters', () => {
    expect(unitLink('v:12', '?mode=semantic')).toBe('/psalms/1/1?mode=semantic')
    expect(readLink('c:2:2')).toBe('/read/psalms/2')
    expect(neighbourhoodLink('p:Noach', new URLSearchParams('k=6'))).toBe('/neighbourhood/parasha/noach?k=6')
    expect(compareLink('c:2:1', 's:2')).toBe('/compare?a=psalms.1&b=genesis.1.4-2.2')
  })

  it('reads the passage of a path in either form', () => {
    expect(passageAt('/read/psalms/2')).toEqual({ view: 'read', id: 'c:2:2' })
    expect(passageAt('/unit/c%3A2%3A2')).toEqual({ view: 'unit', id: 'c:2:2' })
    expect(passageAt('/sequences/1')).toBeUndefined()
    expect(passageAt('/unit/%E0%A4%A')).toBeUndefined()
  })

  it('knows an older address, and leaves a readable one', () => {
    expect(readable('/unit/v%3A12', '?k=20')).toBe('/psalms/1/1?k=20')
    expect(readable('/compare', '?a=c%3A2%3A1&b=psalms.2&marks=changes')).toBe('/compare?a=psalms.1&b=psalms.2&marks=changes')
    expect(readable('/ruth', '')).toBe('/browse/3')
    for (const [p, q] of [['/psalms/1/1', '?k=20'], ['/psalms', ''], ['/compare', '?a=psalms.1&b=psalms.2'], ['/search', '?q=x'], ['/unit/v%3A99', '']]) expect(readable(p, q)).toBeUndefined()
    expect(readableHref('/read/c%3A2%3A2?layers=mood')).toBe('/read/psalms/2?layers=mood')
    expect(tourHref('poetry', 1)).toBe('/poetry?view=pairs&tour=poetry&step=1')
  })

  it('does not take a psalm for a page under /psalms', () => {
    expect(isUnder('/psalms/1', '/psalms')).toBe(false)
    expect(isUnder('/psalms', '/psalms')).toBe(true)
    expect(isUnder('/sequences/1', '/sequences')).toBe(true)
  })

  it('keeps the older form until the server has answered', () => {
    setCanon(undefined)
    expect(unitLink('v:12')).toBe('/unit/v%3A12')
    expect(passagePath('read', 'c:2:2')).toBe('/read/c%3A2%3A2')
    expect(compareLink('c:2:1', 'c:2:2')).toBe('/compare?a=c%3A2%3A1&b=c%3A2%3A2')
    expect(readable('/unit/v%3A12', '')).toBeUndefined()
  })
})

describe('the recent passages', () => {
  it('are kept by id and shown by address, whichever they were opened by', () => {
    visitPassage({ to: '/psalms/2', en: 'Psalms 2', he: 'תהילים ב' })
    visitPassage({ to: '/read/c%3A3%3A1', en: 'Ruth 1', he: 'רות א' })
    visitPassage({ to: '/unit/c%3A2%3A2', en: 'Psalms 2', he: 'תהילים ב' })
    expect(loadRecent().passages.map((p) => p.to)).toEqual(['/psalms/2', '/read/ruth/1'])
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!).passages.map((p: { to: string }) => p.to)).toEqual(['/unit/c%3A2%3A2', '/read/c%3A3%3A1'])
    setCanon(undefined)
    expect(loadRecent().passages.map((p) => p.to)).toEqual(['/unit/c%3A2%3A2', '/read/c%3A3%3A1'])
  })
})

describe('loadCanon', () => {
  it('waits for the server on a first visit, and starts from the kept one after it', async () => {
    setCanon(undefined)
    await loadCanon(async () => CANON)
    expect(addressOf('v:12')).toBe('psalms/1/1')
    setCanon(undefined)
    await loadCanon(() => new Promise(() => {})) // no answer yet
    expect(addressOf('v:12')).toBe('psalms/1/1')
  })

  it('does not hold a first visit for a server that does not answer', async () => {
    vi.useFakeTimers()
    setCanon(undefined)
    const ready = loadCanon(() => new Promise(() => {}))
    await vi.advanceTimersByTimeAsync(3000)
    await ready
    vi.useRealTimers()
    expect(unitLink('v:12')).toBe('/unit/v%3A12')
  })

  it('does without it: no answer, or not one of ours', async () => {
    setCanon(undefined)
    localStorage.setItem(CANON_KEY, '{"books":1}')
    await loadCanon(() => Promise.reject(new Error('offline')))
    await loadCanon(async () => ({}) as Canon)
    expect(addressOf('v:12')).toBeUndefined()
  })
})
