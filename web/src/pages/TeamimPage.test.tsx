// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamimAccentDetail, TeamimResponse, TeamimWords } from '../api/types'
import { LocaleProvider } from '../context/Locale'
import type { Locale } from '../i18n'
import { en } from '../i18n/en'
import { he } from '../i18n/he'
import { NAV_PAGES } from '../lib/nav'
import { MODES, parseMode, VERSE_MODES } from '../lib/urlState'
import { TeamimPage } from './TeamimPage'

const DATA: TeamimResponse = {
  verses: 23206,
  poetic: 4465,
  total: 265421,
  rare_max: 50,
  double: 6,
  sequences: 13428,
  mode_system: 'bm25_teamim',
  max_n: 4,
  claim: { verses: 22987, pairs: 229870, shared: 0.0203, null_mean: 0.0042, null_max: 0.0046, p: 0.000999, holds: true, top: 10, syntax_top: 50, min_accents: 4 },
  scores: [
    { system: 'bm25_teamim', ndcg: 0.006, mrr: 0.0061, recall50: 0.0156, queries: 884 },
    { system: 'bm25_morph', ndcg: 0.0684, mrr: 0.0695, recall50: 0.1318, queries: 884 },
  ],
  known: [
    { accents: ['shalshelet'], system: 'prose', expected: 7, n: 7, listed: 7, missing: [], extra: [], holds: true },
    { accents: ['shalshelet_gedola', 'shalshelet_qetana'], system: 'poetic', expected: 39, n: 39, listed: null, missing: [], extra: [], holds: true },
    { accents: ['merkha_kefula'], system: 'prose', expected: 14, n: 13, listed: 14, missing: ['Ezra 7:25'], extra: [], holds: false },
  ],
  known_holds: false,
  shared: [
    { system: 'prose', sign: '֖', accents: ['tipeha', 'mayela'], told_apart: true },
    { system: 'prose', sign: '֣', accents: ['munah', 'legarmeh'], told_apart: false },
  ],
  accents: [
    { system: 'prose', accent: 'tipeha', kind: 'disjunctive', n: 35991, verses: 18739, books: 37, rare: false },
    { system: 'prose', accent: 'shalshelet', kind: 'disjunctive', n: 7, verses: 7, books: 5, rare: true },
    { system: 'prose', accent: 'munah', kind: 'conjunctive', n: 33087, verses: 15284, books: 37, rare: false },
    { system: 'poetic', accent: 'shalshelet_qetana', kind: 'conjunctive', n: 8, verses: 8, books: 2, rare: true },
  ],
  common: [
    { system: 'prose', seq: ['merkha', 'tipeha', 'merkha', 'silluq'], n: 202, verse_id: 120, label_en: 'Genesis 5:8', label_he: 'בראשית ה:ח' },
    { system: 'poetic', seq: ['dehi', 'munah', 'etnahta', 'tarha', 'munah', 'silluq'], n: 221, verse_id: 14000, label_en: 'Psalms 3:9', label_he: 'תהלים ג:ט' },
  ],
}
const WORDS: TeamimWords = {
  total: 2,
  offset: 0,
  limit: 25,
  system: null,
  accent: null,
  items: [
    { system: 'prose', accent: 'shalshelet', verse_id: 474, display_idx: 0, word: 'וַֽיִּתְמַהְמָ֓הּ', label_en: 'Genesis 19:16', label_he: 'בראשית יט:טז', book_id: 0 },
    { system: 'poetic', accent: 'shalshelet_qetana', verse_id: 14100, display_idx: 2, word: 'אֱ֓לֹהִים', label_en: 'Psalms 3:3', label_he: 'תהלים ג:ג', book_id: 26 },
  ],
}
const TIPEHA: TeamimAccentDetail = {
  ...DATA.accents[1],
  by_book: [
    { book_id: 0, n: 3 },
    { book_id: 2, n: 1 },
  ],
}
const BOOKS = [
  { book_id: 0, name: 'Genesis', he_name: 'בראשית' },
  { book_id: 2, name: 'Leviticus', he_name: 'ויקרא' },
]

const calls: string[] = []
function mockApi(data: TeamimResponse | null = DATA) {
  calls.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url, 'http://x')
      calls.push(u.pathname + u.search)
      if (u.pathname === '/api/teamim' && !data) return new Response(JSON.stringify({ detail: { code: 'stage_missing', stage: 'teamim', message: 'x' } }), { status: 503 })
      const body =
        u.pathname === '/api/teamim' ? data : u.pathname === '/api/teamim/words' ? WORDS : u.pathname === '/api/teamim/accent/prose/shalshelet' ? TIPEHA : u.pathname === '/api/books' ? BOOKS : null
      return new Response(JSON.stringify(body), { status: body ? 200 : 404 })
    }),
  )
}

function Location() {
  const l = useLocation()
  return <output data-testid="loc">{l.pathname + l.search}</output>
}

function renderAt(path: string, locale: Locale = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <LocaleProvider initial={locale}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/teamim" element={<TeamimPage />} />
          </Routes>
          <Location />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TeamimPage (DESIGN.md §16.96, D170)', () => {
  it('states the claim against verses of the same length, and the list’s scores', async () => {
    mockApi()
    const { container } = renderAt('/teamim')
    expect(await screen.findByText(/265,421 accents in 23,206 verses, 4,465 of them in the poetic system\. The verses are chanted to 13,428 different sequences of accents\./)).toBeTruthy()
    expect(screen.getByText(/6 prose verses have two etnahtas/)).toBeTruthy()
    expect(screen.getByText(/its first 10 neighbours by chant were looked for among its first 50 neighbours by clause shape: 2\.0% of them are there \(229,870 pairs\)\. Verses of the same length drawn at random are there 0\.4% of the time \(p < 0\.001\)\./)).toBeTruthy()
    expect(container.querySelector('#tm-claim + p .dv-verdict')?.textContent).toBe('Borne out')
    // a way in to the mode: the first common chant's verse, by chant
    expect(screen.getByRole('link', { name: 'The neighbours of Genesis 5:8 by chant' }).getAttribute('href')).toBe('/unit/v%3A120?mode=teamim')
    const scores = container.querySelector('table.tm-scores')!
    expect([...scores.querySelectorAll('tbody tr')].map((r) => r.textContent)).toEqual(['Chant (accents)0.0060.0060.016', 'Structural0.0680.0700.132'])
    expect(screen.getByText('884 query verses of the dev split.')).toBeTruthy()
  })

  it('sets the tradition’s counts against the text, and says what differs', async () => {
    mockApi()
    renderAt('/teamim')
    expect(await screen.findByText('2 of 3 as counted.')).toBeTruthy()
    const list = screen.getByRole('heading', { name: 'The tradition’s counts' }).closest('section')!
    const rows = within(list).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows[0]).toBe('Shalshelet in the 21 prose books: 7 here, 7 counted, in the 7 verses the list names: as counted')
    expect(rows[1]).toBe('Shalshelet gedola + Shalshelet qetana in Psalms, Proverbs and Job: 39 here, 39 counted: as counted')
    expect(rows[2]).toBe('Merkha kefula in the 21 prose books: 13 here, 14 counted, in the 14 verses the list names: not as counted Listed, not found here: Ezra 7:25.')
  })

  it('lists the rare accents’ words and narrows them to one accent through the address', async () => {
    mockApi()
    renderAt('/teamim')
    expect(await screen.findByText('An accent written at most 50 times in its system: 2 accents, 15 words.')).toBeTruthy()
    const link = await screen.findByRole('link', { name: 'Genesis 19:16' })
    expect(link.getAttribute('href')).toBe('/unit/v%3A474')
    const row = link.closest('tr')!
    expect(row.querySelector('th')?.textContent).toBe('וַֽיִּתְמַהְמָ֓הּ')
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['Genesis 19:16', 'Shalshelet', 'Prose books'])
    fireEvent.change(screen.getByRole('combobox', { name: 'Accent' }), { target: { value: 'prose:shalshelet' } })
    expect(screen.getByTestId('loc').textContent).toBe('/teamim?rare=prose%3Ashalshelet')
    await vi.waitFor(() => expect(calls).toContain('/api/teamim/words?system=prose&accent=shalshelet&limit=25&offset=0'))
  })

  it('lists every accent and opens one book by book', async () => {
    mockApi()
    const { container } = renderAt('/teamim')
    const open = await screen.findByRole('button', { name: 'Shalshelet · Prose books book by book' })
    const row = open.closest('tr')!
    expect(row.querySelector('.type-tag')?.textContent).toBe('rare')
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['Prose books', 'Pause', '7', '7', '5'])
    expect(container.querySelector('table.tm-accents')?.className).toContain('data-table')
    fireEvent.click(open)
    expect(screen.getByTestId('loc').textContent).toBe('/teamim?accent=prose%3Ashalshelet')
    const detail = await screen.findByRole('region', { name: 'Shalshelet (Prose books) book by book' })
    expect([...detail.querySelectorAll('tbody tr')].map((r) => r.textContent)).toEqual(['Genesis3', 'Leviticus1'])
    fireEvent.click(within(detail).getByRole('button', { name: 'its words' }))
    expect(screen.getByTestId('loc').textContent).toBe('/teamim?rare=prose%3Ashalshelet')
  })

  it('lists each system’s commonest chants and the signs two accents share', async () => {
    mockApi()
    renderAt('/teamim')
    const prose = (await screen.findByRole('rowheader', { name: 'Merkha · Tipeha · Merkha · Silluq' })).closest('tr')!
    expect(prose.querySelector('td')?.textContent).toBe('202')
    expect(within(prose).getByRole('link', { name: 'Genesis 5:8' }).getAttribute('href')).toBe('/unit/v%3A120?mode=teamim')
    expect(screen.getByRole('rowheader', { name: 'Dehi · Munah · Etnahta · Tarha · Munah · Silluq' })).toBeTruthy()
    const shared = screen.getByRole('heading', { name: 'One sign, two accents' }).closest('section')!
    const items = within(shared).getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toContain('Tipeha / Mayela · Prose books · told apart by where the sign stands')
    expect(items[1]).toContain('Munah / Legarmeh · Prose books · a munah before a paseq is always counted as a legarmeh here')
  })

  it('says so when the stage did not run, or the claim was not tested', async () => {
    mockApi(null)
    renderAt('/teamim')
    expect(await screen.findByText('The accents were not counted in this build (run bsim teamim).')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'The accents (te’amim)' })).toBeTruthy()
    cleanup()
    mockApi({ ...DATA, claim: null, scores: [] })
    renderAt('/teamim')
    expect(await screen.findByText('The claim was not tested: this build has no list of neighbours by clause shape.')).toBeTruthy()
    expect(screen.queryByText('Does chant find parallels?')).toBeNull()
  })

  it('runs in the Hebrew interface', async () => {
    mockApi()
    renderAt('/teamim?accent=prose%3Ashalshelet', 'he')
    expect(await screen.findByRole('heading', { level: 1, name: 'טעמי המקרא' })).toBeTruthy()
    expect(await screen.findByText('2 מתוך 3 כמניין.')).toBeTruthy()
    expect(screen.getByText(/ב־6 פסוקים בכ״א הספרים יש שתי אתנחתות/)).toBeTruthy()
    const list = screen.getByRole('heading', { name: 'מנייני המסורת' }).closest('section')!
    expect(within(list).getAllByRole('listitem')[0].textContent).toBe('שלשלת בכ״א הספרים: 7 כאן, 7 לפי המניין, ב־7 הפסוקים שהרשימה מונה: כמניין')
    expect(await screen.findByRole('region', { name: 'שלשלת (כ״א הספרים) לפי ספר' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: 'מרכא · טפחא · מרכא · סילוק' })).toBeTruthy()
    expect((await screen.findByRole('link', { name: 'בראשית יט:טז' })).closest('tr')!.textContent).toContain('שלשלת')
  })

  it('has a name for every accent in both languages, the same keys', () => {
    expect(Object.keys(he.tm.names).sort()).toEqual(Object.keys(en.tm.names).sort())
    expect(Object.values(he.tm.names).every((n) => /[א-ת]/.test(n))).toBe(true)
  })

  it('is in the nav under Poetry and form, and the mode is a verse’s only', () => {
    const at = NAV_PAGES.findIndex((p) => p.to === '/teamim')
    expect(NAV_PAGES[at].group).toBe('patterns')
    expect(NAV_PAGES[at - 1].to).toBe('/prophetic') // among the pages of poetry and form
    expect(en.nav.teamim.label).toBe('Accents (te’amim)')
    expect(he.nav.teamim.label).toBe('טעמי המקרא')
    expect(MODES).not.toContain('teamim')
    expect(VERSE_MODES[VERSE_MODES.length - 1]).toBe('teamim')
    expect(parseMode('teamim', VERSE_MODES)).toBe('teamim')
    expect(parseMode('teamim', MODES)).toBe('fused') // a chapter has no list by chant
    expect(en.modes.names.teamim).toBe('Chant')
    expect(he.modes.names.teamim).toBe('טעמים')
  })
})
