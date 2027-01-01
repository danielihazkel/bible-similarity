import { describe, expect, it } from 'vitest'
import { headTexts } from './heads'

const APP = Object.values(import.meta.glob('../App.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]

describe("the pages' names and descriptions for the server", () => {
  const { he, en } = headTexts()

  it('cover every page with an address of its own, in both languages', () => {
    const routes = [...APP.matchAll(/path="([^":*]+)"/g)].map((m) => `/${m[1]}`)
    expect(routes.length).toBeGreaterThan(60)
    for (const t of [he, en]) expect(routes.filter((r) => !t.pages[r]?.[0] || !t.pages[r][1])).toEqual([])
    expect(Object.keys(he.pages)).toEqual(Object.keys(en.pages))
  })

  it('hold text only, with the same values to fill in', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const k of ['closest', 'similar', 'read', 'neighbourhood', 'compare', 'compareNote', 'bookNote', 'previous', 'next', 'missing'] as const) {
      expect(typeof he[k]).toBe('string')
      expect(holes(he[k])).toEqual(holes(en[k]))
    }
    expect(JSON.parse(JSON.stringify({ he, en }))).toEqual({ he, en })
  })
})
