// @vitest-environment jsdom
// D173: the front page (`/`) and its clips
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Clip } from '../components/Clip'
import { LocaleProvider } from '../context/Locale'
import { frEn } from '../i18n/pages/front'
import { frHe } from '../i18n/pages/he/front'
import TIMES from '../assets/clips/clips.json'
import { clipFile, type ClipName, clipSize, stepAt } from '../lib/clips'
import { BROWSE, NAV_PAGE } from '../lib/nav'
import { visitPassage } from '../lib/recent'
import { FrontPage } from './FrontPage'

const NAMES = Object.keys(frEn.features) as ClipName[]

// jsdom has no observer and plays nothing: both stand-ins are driven by the test
let observers: { cb: IntersectionObserverCallback; margin: string }[] = []
const play = vi.fn(async () => {})
const pause = vi.fn()
const near = () => act(() => observers.filter((o) => o.margin !== '').forEach((o) => o.cb([{ isIntersecting: true }] as IntersectionObserverEntry[], {} as IntersectionObserver)))
const seen = (on: boolean) => act(() => observers.filter((o) => o.margin === '').forEach((o) => o.cb([{ isIntersecting: on }] as IntersectionObserverEntry[], {} as IntersectionObserver)))
const media = (matching: string) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes(matching), media: q, addEventListener: () => {}, removeEventListener: () => {} }))

beforeEach(() => {
  observers = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback, o?: IntersectionObserverInit) {
        observers.push({ cb, margin: o?.rootMargin ?? '' })
      }
      observe() {}
      disconnect() {}
    },
  )
  media('nothing')
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  play.mockClear()
  pause.mockClear()
  localStorage.clear()
})

const show = (ui: React.ReactNode, locale: 'en' | 'he' = 'en') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider initial={locale}>
        <MemoryRouter>{ui}</MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  )

describe('the front page', () => {
  it.each(['en', 'he'] as const)('says what the site is, and every feature has its page (%s)', (locale) => {
    const t = locale === 'en' ? frEn : frHe
    show(<FrontPage />, locale)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.title)
    expect(screen.getByRole('link', { name: t.start }).getAttribute('href')).toBe(BROWSE)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(NAMES.map((n) => t.features[n].title))
    const tries = screen.getAllByRole('link', { name: new RegExp(`^${t.tryIt}: `) }).map((a) => a.getAttribute('href')!.split('?')[0])
    expect(tries).toEqual(['/unit/c%3A26%3A14', '/compare', '/read/c%3A26%3A29', '/genealogy', '/places'])
    expect(screen.queryByRole('navigation')).toBeNull() // nothing was read here yet
    // the pages under "and more" are the nav's
    for (const k of Object.keys(t.more)) expect(NAV_PAGE.has(`/${k}`), k).toBe(true)
  })

  it('the two verses are one but for the first word', () => {
    show(<FrontPage />)
    const [a, b] = [...document.querySelectorAll('.front-pair blockquote p')].map((p) => p.textContent!.split(' '))
    expect(a.slice(1)).toEqual(b.slice(1))
    expect(a[0]).not.toBe(b[0])
  })

  it('has the last three passages for a reader who comes back', () => {
    for (const n of [1, 2, 3, 4]) visitPassage({ to: `/unit/c%3A0%3A${n}`, en: `Genesis ${n}`, he: `בראשית ${n}` })
    show(<FrontPage />)
    const line = screen.getByRole('navigation', { name: frEn.resume })
    expect(within(line).getAllByRole('link').map((a) => a.textContent)).toEqual(['Genesis 4', 'Genesis 3', 'Genesis 2', frEn.resumeAll])
  })
})

describe('a clip', () => {
  const steps = frEn.features.similar.steps
  const clip = () => show(<Clip name="similar" title="Similar" steps={steps} />)
  const video = () => document.querySelector('video')!

  it('is there in each language and size, with a time for each step', () => {
    for (const n of NAMES)
      for (const l of ['en', 'he'] as const)
        for (const z of ['wide', 'narrow'] as const) {
          const f = clipFile(n, l, z)
          expect(f?.poster, `${n}.${l}.${z}`).toBeTruthy()
          expect(f!.steps).toHaveLength((l === 'en' ? frEn : frHe).features[n].steps.length)
          expect([...f!.steps].sort((a, b) => a - b)).toEqual(f!.steps)
          expect(f!.steps[0]).toBe(0)
          expect(clipSize(n, z).w).toBeGreaterThan(300)
        }
    expect(Object.keys(TIMES)).toHaveLength(NAMES.length * 4)
  })

  it('loads when it is near, plays while it is seen', () => {
    clip()
    expect(video().getAttribute('src')).toBeNull()
    expect(video().getAttribute('poster')).toBeNull()
    near()
    expect(video().getAttribute('src')).toContain('similar.en.wide')
    expect(play).not.toHaveBeenCalled()
    seen(true)
    expect(play).toHaveBeenCalledTimes(1)
    pause.mockClear()
    seen(false)
    expect(pause).toHaveBeenCalledTimes(1)
  })

  it('stops when told, and stays stopped', () => {
    clip()
    near()
    seen(true)
    fireEvent.play(video())
    fireEvent.click(screen.getByRole('button', { name: 'Pause the clip: Similar' }))
    fireEvent.pause(video())
    expect(screen.getByRole('button', { name: 'Play the clip: Similar' })).toBeTruthy()
    play.mockClear()
    seen(false)
    seen(true)
    expect(play).not.toHaveBeenCalled()
    expect(video().getAttribute('src')).toBeTruthy() // the picture it stopped at stays
  })

  it('with less motion asked for, waits with its poster until its button is pressed', () => {
    media('prefers-reduced-motion')
    clip()
    near()
    seen(true)
    expect(video().getAttribute('src')).toBeNull()
    expect(video().getAttribute('poster')).toBeTruthy()
    expect(play).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Play the clip: Similar' }))
    expect(video().getAttribute('src')).toBeTruthy()
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('marks the step on screen', () => {
    clip()
    const at = clipFile('similar', 'en', 'wide')!.steps
    Object.defineProperty(video(), 'currentTime', { value: at[2] + 0.1, configurable: true })
    fireEvent.timeUpdate(video())
    expect(document.querySelector('.clip-steps .on')!.textContent).toBe(steps[2])
    expect([stepAt(at, 0), stepAt(at, at[1]), stepAt(at, 99), stepAt([], 3)]).toEqual([0, 1, at.length - 1, 0])
  })

  it('is its steps alone where it was not recorded', () => {
    show(<Clip name={'absent' as ClipName} title="Absent" steps={['one', 'two']} />)
    expect(document.querySelector('video')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['one', 'two'])
    expect(document.querySelector('.on')).toBeNull()
  })
})
