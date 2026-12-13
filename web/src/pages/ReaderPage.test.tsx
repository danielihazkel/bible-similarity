// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReaderResponse, StructureResponse, UnitDetail, UnitParallelism, UnitSummary, Verse } from '../api/types'
import { LocaleProvider } from '../context/Locale'
import { layerFamilies, LAYERS, layersParam, parseLayers, PRESETS, presetOf, toggleLayer } from '../lib/layers'
import { ReaderPage } from './ReaderPage'

const CHAPTER: UnitSummary = {
  unit_id: 'c:0:1',
  unit_type: 'chapter',
  label_en: 'Genesis 1',
  label_he: 'בראשית א',
  book_id: 0,
  start_verse_id: 0,
  end_verse_id: 1,
  n_verses: 2,
  marker: null,
}
const verse = (id: number, n: number, tokens: string[]): Verse => ({
  verse_id: id,
  book_id: 0,
  chapter: 1,
  verse: n,
  ref: `Genesis 1:${n}`,
  ref_he: `בראשית א:${n}`,
  text_display: tokens.join(' '),
  display_tokens: tokens,
  ketiv_note: null,
})
const DETAIL: UnitDetail = {
  unit: CHAPTER,
  verses: [verse(0, 1, ['בְּרֵאשִׁית', 'בָּרָא', 'אֱלֹהִים']), verse(1, 2, ['וַיֹּאמֶר', 'אֱלֹהִים', 'יְהִי', 'אוֹר'])],
  parents: [],
  prev_id: null,
  next_id: 'c:0:2',
}
const VERSE_DETAIL: UnitDetail = {
  ...DETAIL,
  unit: { ...CHAPTER, unit_id: 'v:1', unit_type: 'verse', start_verse_id: 1, end_verse_id: 1, n_verses: 1 },
  verses: [DETAIL.verses[1]],
}
const READER: ReaderResponse = {
  unit: CHAPTER,
  rare_verses: 3,
  computed: { speech: true, phrases: true, wordplay: true, ketiv: true, gaps: true, refrains: true, mood: true, sources: true, places: true, divine: true, reception: true, witnesses: true, prophetic: true },
  speakers: [{ lemma: '430', he: 'אלהים', divine: true, n_words: 2, to: ['אדם'] }],
  refrains: [{ refrain_id: 7, text: 'וַיֹּאמֶר אֱלֹהִים', k: 9, known: null }],
  places: [{ place_id: 5, he: 'ראשית', kind: 'region' }],
  verses: [
    {
      verse_id: 0,
      refrains: {},
      mood: { '0': 'distress' },
      source: { side: 'P', prob: 0.83, reference: 'P' },
      speech: {},
      phrases: { '0': 6 },
      rare: { '1': 1 },
      wordplay: [
        {
          display: 1,
          partner_vid: 1,
          partner_display: 3,
          partner_label: 'Genesis 1:2',
          partner_label_he: 'בראשית א:ב',
          form: 'ברא',
          partner_form: 'אור',
          kind: 'metathesis',
          q: 0.01,
        },
      ],
      ketiv: [],
      gap: null,
      gematria: [913, 203, 86],
      teamim: ['tipeha', 'munah', 'etnahta silluq'],
      teamim_system: 'prose',
      places: { '0': 5 }, divine: { '1': 'elohim' }, reception: { mishnah: 2, tosefta: 0, bavli: 5, yerushalmi: 0, total: 7 }, witnesses: { sp: 3, scrolls: 1, scroll_variants: 2 }, mainline: { '0': 'background' }, prophetic: { '1': 'woe' },
    },
    {
      verse_id: 1,
      refrains: { '0': 0, '1': 0 },
      mood: { '1': 'praise', '2': 'praise' },
      source: { side: 'P', prob: 0.6, reference: 'nonP' },
      speech: { '2': 0, '3': 0 },
      phrases: {},
      rare: {},
      wordplay: [],
      ketiv: [{ display: [3], ketiv: 'אר', qere: 'אוֹר', cls: 'vowel_letter' }],
      gap: { score: 0.98, kind: 'turn', mam: 'pe', chapter: false },
      gematria: [257, 86, 25, 207],
      teamim: ['', 'merkha', '', 'silluq'],
      teamim_system: 'prose',
      places: {}, divine: {}, reception: {}, witnesses: {}, mainline: {}, prophetic: {},
    },
  ],
}
const STRUCTURE = {
  unit: CHAPTER,
  verse_ids: [0, 1],
  leitworte: [{ lemma: '430', he_lemma: 'אלהים', count: 2, expected: 0.4, g2: 9, multiple_of: [], occurrences: { '0': [2], '1': [1] } }],
  root_leitworte: [
    {
      root: '1254',
      root_he: 'ברא',
      count: 1,
      expected: 0.1,
      g2: 5,
      lemmas: [],
      hidden: true,
      occurrences: { '0': [1] },
    },
  ],
} as unknown as StructureResponse
const HALVES = {
  unit: CHAPTER,
  parallel_at: 0.5,
  mean_prob: null,
  share_parallel: null,
  n_scored: 0,
  verses: [{ verse_id: 1, n_cola: 2, cola: [[0, 1], [2, 3]], clauses: [] }],
} as unknown as UnitParallelism

function Location() {
  const l = useLocation()
  return (
    <>
      <output data-testid="loc">{l.pathname + l.search}</output>
      <output data-testid="hash">{l.hash}</output>
    </>
  )
}

function renderAt(path: string, locale: 'en' | 'he' = 'en', reader: ReaderResponse = READER) {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url)
      const p = decodeURIComponent(new URL(url, 'http://x').pathname)
      const body =
        p === '/api/unit/c:0:1'
          ? DETAIL
          : p === '/api/unit/v:1'
            ? VERSE_DETAIL
            : p === '/api/reader/c:0:1'
              ? reader
              : p === '/api/structure/c:0:1'
                ? STRUCTURE
                : p === '/api/parallelism/c:0:1'
                  ? HALVES
                  : null
      return new Response(JSON.stringify(body ?? { detail: 'nope' }), { status: body ? 200 : 404 })
    }),
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const r = render(
    <QueryClientProvider client={client}>
      <LocaleProvider initial={locale}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/read/:unitId" element={<ReaderPage />} />
          </Routes>
          <Location />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  )
  return { ...r, calls }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('layers in the URL', () => {
  it('reads the default set, an explicit list and none', () => {
    expect([...parseLayers(null)]).toEqual(['speakers', 'leitworte', 'turns'])
    expect([...parseLayers('rare,cola,bogus')]).toEqual(['cola', 'rare'])
    expect(parseLayers('').size).toBe(0)
  })
  it('switches one layer, back to no parameter at the default set', () => {
    expect(toggleLayer(parseLayers(null), 'cola')).toBe('speakers,cola,leitworte,turns')
    expect(toggleLayer(parseLayers('speakers,cola,leitworte,turns'), 'cola')).toBeNull()
    expect(toggleLayer(parseLayers('rare'), 'rare')).toBe('')
  })
  it('puts every layer under the nav family of its analysis, in the nav’s order', () => {
    const groups = layerFamilies()
    expect(groups.map((g) => [g.section ?? g.group, g.items])).toEqual([
      ['parallels', ['phrases']],
      ['poetryForm', ['cola', 'leitworte', 'refrains', 'wordplay', 'mood', 'turns', 'prophetic']],
      ['wordsNames', ['rare', 'ketiv', 'divine', 'witnesses']],
      ['lettersNumbers', ['gematria']],
      ['narrative', ['reception', 'mainline']],
      ['overview', ['speakers', 'sources', 'places']],
    ])
    expect(groups.flatMap((g) => g.items).sort()).toEqual([...LAYERS].sort())
  })
  it('names sets of layers, and knows the set that is on', () => {
    expect(layersParam(PRESETS.default)).toBeNull()
    expect(layersParam(PRESETS.none)).toBe('')
    expect(layersParam(PRESETS.poetry)).toBe('cola,leitworte,refrains,wordplay,mood')
    expect(layersParam(PRESETS.narrative)).toBe('speakers,turns,places,mainline')
    expect(presetOf(parseLayers(null))).toBe('default')
    expect(presetOf(parseLayers(''))).toBe('none')
    expect(presetOf(parseLayers('mood,cola,leitworte,wordplay,refrains'))).toBe('poetry')
    expect(presetOf(parseLayers('speakers,turns'))).toBeUndefined()
  })
})

describe('ReaderPage', () => {
  it('paints speakers, Leitworte and turns by default', async () => {
    const { container, calls } = renderAt('/read/c%3A0%3A1')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .spk-0')).toHaveLength(2))
    expect(container.querySelector('.reader-text .spk-0')?.getAttribute('title')).toBe('spoken by אלהים')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .lw-0')).toHaveLength(2))
    expect(container.querySelector('.reader-text .lw-0')?.getAttribute('title')).toBe('Leitwort אלהים: 2 times here, 0.4 expected')
    expect(container.querySelector('.reader-gap.gap-turn')?.textContent).toBe('פturn')
    expect(screen.getByText(/2 words/).closest('.layer-key')?.textContent).toContain('(God)')
    expect(screen.getByText(/2 words/).closest('.layer-key')?.textContent).toContain('to אדם')
    // layers that are off are neither fetched nor painted
    expect(calls.some((c) => c.includes('/parallelism/'))).toBe(false)
    expect(container.querySelector('.ph, .wp, .w-mark')).toBeNull()
    expect(screen.getByRole('link', { name: /Next/ }).getAttribute('href')).toBe('/read/c%3A0%3A2')
  })

  it('turns layers on and off through the URL', async () => {
    const { container, calls } = renderAt('/read/c%3A0%3A1')
    await screen.findByRole('button', { name: 'Verse halves' })
    fireEvent.click(screen.getByRole('button', { name: 'Verse halves' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1?layers=speakers%2Ccola%2Cleitworte%2Cturns'))
    await waitFor(() => expect(container.querySelectorAll('.colon-break')).toHaveLength(1))
    expect(calls.some((c) => c.includes('/parallelism/'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Speakers' }))
    await waitFor(() => expect(container.querySelector('.reader-text .spk')).toBeNull())
    expect(screen.getByRole('button', { name: 'Speakers' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('marks shared phrases, rare words, ketiv and wordplay partners', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=phrases,rare,ketiv,wordplay')
    await waitFor(() => expect(container.querySelector('.ph-3')).not.toBeNull())
    expect(container.querySelector('.ph-3')?.getAttribute('title')).toBe('in a phrase shared with 6 other verses')
    const marks = [...container.querySelectorAll('.w-mark')].map((s) => s.textContent)
    expect(marks).toEqual(['1', 'ק'])
    const play = container.querySelector('.wp')!
    // a word's tooltip lists what every layer says about it
    expect(play.getAttribute('title')).toBe('sounds like אור (Genesis 1:2): Letters swapped\nnowhere else in the Bible (hapax legomenon)')
    fireEvent.click(play)
    await waitFor(() => expect(container.querySelectorAll('.wp-partner')).toHaveLength(1))
    expect(container.querySelector('.wp-partner')?.textContent).toContain('אוֹר')
    expect(container.querySelector('.wp-partner')?.getAttribute('title')).toBe('written אר, read אוֹר: A vowel letter')
  })

  it('adds each word’s letter value and each verse’s total', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=gematria')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .gm-total')).toHaveLength(2))
    const marks = [...container.querySelectorAll('.w-mark')].map((s) => s.textContent)
    expect(marks).toEqual(['=913', '=203', '=86', '=257', '=86', '=25', '=207'])
    const [a] = container.querySelectorAll('.reader-text .gm-total')
    expect(a.textContent).toBe('=1202')
    expect(a.getAttribute('href')).toBe('/gematria?q=1202&view=verses')
    expect(screen.getByText(/=913 after a word: its letter value/)).toBeTruthy()
  })

  it('marks the places named and links them to the map', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=places')
    await waitFor(() => expect(container.querySelector('.reader-text .pl.pl-region')).not.toBeNull())
    expect(container.querySelector('.reader-text .pl')?.getAttribute('title')).toContain('ראשית: Region')
    expect(screen.getByRole('link', { name: 'ראשית' }).getAttribute('href')).toBe('/places?unit=c%3A0%3A1&p=5')
    expect(screen.getByRole('link', { name: 'all on the map' }).getAttribute('href')).toBe('/places?unit=c%3A0%3A1')
  })

  it('draws a line above each name of God', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=divine')
    await waitFor(() => expect(container.querySelector('.reader-text .dv.dv-elohim')).not.toBeNull())
    expect(container.querySelector('.reader-text .dv')?.getAttribute('title')).toContain('a name of God: אלהים')
    expect(container.querySelectorAll('.reader-text .dv')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'the mix of every chapter' }).getAttribute('href')).toBe('/divine')
  })

  it('boxes the words that mark a prophetic form', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=prophetic')
    await waitFor(() => expect(container.querySelector('.reader-text .pf.pf-woe')).not.toBeNull())
    expect(container.querySelector('.reader-text .pf')?.getAttribute('title')).toContain('a woe saying')
    expect(container.querySelectorAll('.reader-text .pf')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Every finding on the prophetic forms page' }).getAttribute('href')).toBe('/prophetic')
  })

  it('counts each verse’s rabbinic citations, linked to who cites it', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=reception')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .rc-total')).toHaveLength(1))
    const [a] = container.querySelectorAll('.reader-text .rc-total')
    expect(a.textContent).toBe('7')
    expect(a.getAttribute('href')).toBe('/reception?unit=v%3A0')
    expect(a.getAttribute('title')).toBe('cited 7 times in the rabbinic texts: Mishnah 2 · Bavli 5')
    expect(screen.getByRole('link', { name: 'Rabbinic reception' }).getAttribute('href')).toBe('/reception')
  })

  it('counts each verse’s variants in the other witnesses, linked to the comparison', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=witnesses')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .wt-total')).toHaveLength(1))
    const [a] = container.querySelectorAll('.reader-text .wt-total')
    expect(a.textContent).toBe('ש 3 · ק 2')
    expect(a.getAttribute('href')).toBe('/witnesses?unit=v%3A0')
    expect(a.getAttribute('title')).toBe('the Samaritan: 3 variants; 1 scroll: 2 variants')
    expect(screen.getByRole('link', { name: 'Other witnesses' }).getAttribute('href')).toBe('/witnesses')
  })

  it('marks the refrains and links to them', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=refrains')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .rf')).toHaveLength(2))
    expect(container.querySelector('.reader-text .rf')?.getAttribute('title')).toBe('refrain וַיֹּאמֶר אֱלֹהִים: in 9 verses')
    expect(screen.getByRole('link', { name: 'Every refrain here' }).getAttribute('href')).toBe('/refrains?unit=c%3A0%3A1&all=1')
  })

  it('marks words of distress and praise', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=mood')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .md-praise')).toHaveLength(2))
    const distress = container.querySelectorAll('.reader-text .md-distress')
    expect(distress).toHaveLength(1)
    expect(distress[0].textContent).toBe('בְּרֵאשִׁית')
    expect(distress[0].getAttribute('title')).toBe('a word of distress')
    expect(screen.getByText(/A bar under a word: solid, a word of praise/)).toBeTruthy()
  })

  it('tags each verse with its side of the P / non-P split', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=sources')
    await waitFor(() => expect(container.querySelectorAll('.reader-text .src-tag')).toHaveLength(2))
    const [a, b] = container.querySelectorAll('.reader-text .src-tag')
    expect(a.textContent).toBe('P')
    expect(a.getAttribute('title')).toBe('P-like (83% P-like); the critics: P')
    expect(b.classList.contains('src-differs')).toBe(true)
    expect(screen.getByRole('link', { name: "The split on the Pentateuch's sources page" }).getAttribute('href')).toBe('/pentateuch')
  })

  it('counts Leitworte by root on request', async () => {
    const { container } = renderAt('/read/c%3A0%3A1?layers=leitworte')
    fireEvent.click(await screen.findByRole('radio', { name: 'By root' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1?layers=leitworte&lw=root'))
    await waitFor(() => expect(container.querySelector('.reader-text .lw-0')?.textContent).toBe('בָּרָא'))
  })

  it('says which layers this build did not compute', async () => {
    renderAt('/read/c%3A0%3A1?layers=speakers,turns', 'en', {
      ...READER,
      computed: { speech: false, phrases: true, wordplay: true, ketiv: true, gaps: false },
      speakers: [],
      verses: READER.verses.map((v) => ({ ...v, speech: {}, gap: null })),
    })
    expect(await screen.findByText('Speakers: not computed in this build.')).toBeTruthy()
    expect(screen.getByText('Turns: not computed in this build.')).toBeTruthy()
  })

  it('reads in Hebrew', async () => {
    const { container } = renderAt('/read/c%3A0%3A1', 'he')
    expect(await screen.findByRole('button', { name: 'מילים מנחות' })).toBeTruthy()
    await waitFor(() => expect(container.querySelector('.reader-text .spk-0')?.getAttribute('title')).toBe('בפי אלהים'))
    expect(container.querySelector('.gap-kind')?.textContent).toBe('מפנה')
  })

  it('reads a verse in its chapter, at the verse', async () => {
    const { container } = renderAt('/read/v%3A1?layers=rare')
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe("/read/c%3A0%3A1?layers=rare"))
    expect(screen.getByTestId('hash').textContent).toBe('#v1')
    // every verse can be landed on; the one the address names is marked
    await waitFor(() => expect(container.querySelector('.reader-text li.at')?.id).toBe('v1'))
    expect(container.querySelectorAll('.reader-text li.at')).toHaveLength(1)
    expect(container.querySelectorAll('.reader-text li[id^="v"]').length).toBe(container.querySelectorAll('.reader-text li').length)
    // a layer switched: the verse is still in the address, and still marked
    fireEvent.click(screen.getByRole('button', { name: 'Speakers' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toContain('speakers'))
    expect(screen.getByTestId('hash').textContent).toBe('#v1')
    expect(container.querySelector('.reader-text li.at')?.id).toBe('v1')
  })

  it('marks no verse when a chapter is opened as a whole', async () => {
    const { container } = renderAt('/read/c%3A0%3A1')
    await screen.findByRole('button', { name: 'Speakers' })
    expect(container.querySelector('.reader-text li.at')).toBeNull()
  })

  it('groups the layers under the nav’s families, each a named group', async () => {
    renderAt('/read/c%3A0%3A1')
    await screen.findByRole('button', { name: 'Speakers' })
    const layers = screen.getByRole('group', { name: 'Layers' })
    const names = ['Parallels', 'Poetry and form', 'Words and names', 'Letters and numbers', 'Narrative', 'Overview']
    for (const n of names) expect(within(layers).getByRole('group', { name: n })).toBeTruthy()
    expect(within(within(layers).getByRole('group', { name: 'Overview' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Speakers', 'P / non-P', 'Places'])
    expect(within(within(layers).getByRole('group', { name: 'Letters and numbers' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Gematria'])
  })

  it('switches to a named set of layers, marks the one that is on, and resets', async () => {
    const { container } = renderAt('/read/c%3A0%3A1')
    await screen.findByRole('button', { name: 'Speakers' })
    const set = (name: string) => screen.getByRole('button', { name })
    expect(set('Default').getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
    fireEvent.click(set('Poetry'))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1?layers=cola%2Cleitworte%2Crefrains%2Cwordplay%2Cmood'))
    expect(set('Poetry').getAttribute('aria-pressed')).toBe('true')
    expect(set('Default').getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelectorAll('.layer-toggle.on')).toHaveLength(5)
    // a layer switched by hand: no set is on
    fireEvent.click(screen.getByRole('button', { name: 'Places' }))
    await waitFor(() => expect(container.querySelectorAll('.layer-toggle.on')).toHaveLength(6))
    expect(container.querySelectorAll('.layer-preset.on')).toHaveLength(0)
    fireEvent.click(set('None'))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1?layers='))
    expect(container.querySelector('details.reader-key')).toBeNull() // nothing to explain
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1'))
    expect(set('Default').getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull()
  })

  it('folds the key to the marks, and keeps it folded in the address', async () => {
    const { container } = renderAt('/read/c%3A0%3A1')
    await screen.findByRole('button', { name: 'Speakers' })
    const key = container.querySelector('details.reader-key') as HTMLDetailsElement
    expect(key.open).toBe(true)
    expect(key.querySelector('summary')?.textContent).toBe('Key what the marks of 3 layers mean')
    expect(key.querySelectorAll('.reader-legend > li')).toHaveLength(3)
    key.open = false
    fireEvent(key, new Event('toggle'))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/read/c%3A0%3A1?key=0'))
    expect(screen.getByRole('button', { name: 'Reset' })).toBeTruthy()
    cleanup()
    const again = renderAt('/read/c%3A0%3A1?key=0&layers=rare')
    await screen.findByRole('button', { name: 'Speakers' })
    const folded = again.container.querySelector('details.reader-key') as HTMLDetailsElement
    expect(folded.open).toBe(false)
    expect(folded.querySelector('summary')?.textContent).toBe('Key what the marks of 1 layer mean')
  })

  it('on a phone folds the layers under one button and starts with the key folded (M182)', async () => {
    // a phone's width: every query of the page holds
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    const { container } = renderAt('/read/c%3A0%3A1')
    const fold = await screen.findByRole('button', { name: 'Layers · 3 on' })
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    const bar = container.querySelector<HTMLElement>('#layer-bar')!
    expect(bar.hidden).toBe(true)
    const key = container.querySelector('details.reader-key') as HTMLDetailsElement
    expect(key.open).toBe(false)
    // nothing differs from a phone's start: no Reset
    expect(screen.queryByRole('button', { name: 'Reset', hidden: true })).toBeNull()
    fireEvent.click(fold)
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(bar.hidden).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Places' }))
    await screen.findByRole('button', { name: 'Layers · 4 on' })
    // opened, the key is in the address: on a phone folded is what needs no saying
    key.open = true
    fireEvent(key, new Event('toggle'))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toContain('key=1'))
    vi.unstubAllGlobals()
  })

  it('lists what the layers say about a clicked word, by layer', async () => {
    const { container } = renderAt('/read/c%3A0%3A1')
    await waitFor(() => expect(container.querySelector('.reader-text .spk-0')).toBeTruthy())
    const word = container.querySelector('.reader-text .spk-0') as HTMLElement
    const said = word.getAttribute('title')!.split('\n')
    fireEvent.click(word)
    const notes = within(await screen.findByLabelText('Word analysis')).getByRole('list', { name: 'What the layers say about this word' })
    const rows = within(notes).getAllByRole('listitem')
    // the tooltip's lines, each under its layer's name
    expect(rows.map((li) => li.textContent!.replace(/^(Speakers|Leitworte) /, ''))).toEqual(said)
    expect(rows[0].querySelector('b')?.textContent).toBe('Speakers')
    // a word no layer marks has no such list
    const plain = [...container.querySelectorAll<HTMLElement>('.reader-text [data-word]')].find((w) => !w.getAttribute('title'))!
    fireEvent.click(plain)
    await waitFor(() => expect(within(screen.getByLabelText('Word analysis')).queryByRole('list', { name: 'What the layers say about this word' })).toBeNull())
  })

  it('names a clicked word’s accents, linked to the accents page (§16.96)', async () => {
    const { container } = renderAt('/read/c%3A0%3A1')
    await waitFor(() => expect(container.querySelector('.reader-text .spk-0')).toBeTruthy())
    const words = [...container.querySelectorAll<HTMLElement>('.reader-text [data-word]')]
    fireEvent.click(words[2]) // the last word of Genesis 1:1 here: etnahta and silluq
    const panel = await screen.findByLabelText('Word analysis')
    const line = panel.querySelector('.word-accents')!
    expect(line.textContent).toBe('Accents Etnahta · Silluq')
    expect(line.querySelector('a')?.getAttribute('href')).toBe('/teamim')
    fireEvent.click(words[3]) // a word joined to the next by no accent of its own
    await waitFor(() => expect(screen.getByLabelText('Word analysis').querySelector('.word-accents')).toBeNull())
  })

  it('names the sets, the families and the key in Hebrew', async () => {
    const { container } = renderAt('/read/c%3A0%3A1', 'he')
    await screen.findByRole('button', { name: 'מילים מנחות' })
    expect(screen.getByRole('button', { name: 'ברירת המחדל' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('group', { name: 'שירה וצורה' })).toBeTruthy()
    expect(container.querySelector('details.reader-key summary')?.textContent).toBe('מקרא הסימנים 3 שכבות: מה הן מסמנות')
  })
})
