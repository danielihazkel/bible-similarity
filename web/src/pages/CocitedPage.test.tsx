// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CocitedPair, CocitedPairs, CocitedResponse } from '../api/types'
import { LocaleProvider } from '../context/Locale'
import type { Locale } from '../i18n'
import { CocitedPage } from './CocitedPage'

const scores = (ndcg: number) => ({ 'recall@1': 0.01, 'recall@10': 0.05, 'mrr@10': 0.03, 'ndcg@10': ndcg, queries: 100 })
const by = (lex: number, sem: number, fused: number) => ({ lexical: scores(lex), semantic: scores(sem), fused: scores(fused) })
const known = (a: number, b: number, a_ref: string, b_ref: string, where: string, found: boolean, long_only = false) => ({
  where,
  where_he: 'בבלי פסחים סו ע״א',
  a_vid: a,
  b_vid: b,
  a_ref,
  a_ref_he: 'במדבר ט:ב',
  b_ref,
  b_ref_he: 'במדבר כח:ב',
  found,
  pair_id: found ? 4 : null,
  passages: found ? 3 : 0,
  long_only,
})
const DATA: CocitedResponse = {
  citations: 71101,
  passages: 29964,
  passages_used: 11285,
  passages_long: 1820,
  pairs: 27873,
  pairs_repeated: 3000,
  pairs_between_books: 20000,
  pairs_sefaria: 900,
  by_corpus: { mishnah: 2000, tosefta: 900, bavli: 12000, yerushalmi: 7000, midrash: 9000 },
  in_fused: 5282,
  share: 0.1895,
  null: { canon: 0.0071, book: 0.0146 },
  null_max: { canon: 0.009, book: 0.017 },
  p: { canon: 0.005, book: 0.005 },
  holds: true,
  book_holds: true,
  leads: 1821,
  known: [known(1, 2, 'Numbers 9:2', 'Numbers 28:2', 'Pesachim 66a', true), known(3, 4, 'Ruth 2:4', 'Judges 6:12', 'Mishnah Berakhot 9:5', false, true)],
  known_found: 1,
  known_holds: false,
  gold: {
    split: 'dev',
    systems: { lexical: 'bm25_lemma', semantic: 'berel_sup_csls', fused: 'fused' },
    sefaria: by(0.176, 0.15, 0.193),
    sefaria_pairs: 1204,
    at: {
      '1': { pairs: 3700, queries: 1757, also_sefaria: 0.04, results: by(0.029, 0.03, 0.035) },
      '2': { pairs: 276, queries: 216, also_sefaria: 0.2, results: by(0.063, 0.078, 0.092) },
    },
  },
  max_verses: 6,
  top_k: 50,
  shuffles: 200,
  alpha: 0.05,
  lead_min_passages: 2,
  window: 2,
}
const verse = (id: number, ref: string, text: string) => ({
  verse_id: id,
  book_id: 3,
  chapter: 9,
  verse: 2,
  ref,
  ref_he: 'במדבר ט:ב',
  text_display: text,
  display_tokens: text.split(' '),
  ketiv_note: null,
})
const PAIR: CocitedPair = {
  pair_id: 4,
  a_ref: 'Numbers 9:2',
  a_ref_he: 'במדבר ט:ב',
  b_ref: 'Numbers 28:2',
  b_ref_he: 'במדבר כח:ב',
  passages: 3,
  corpora: 2,
  by_corpus: { bavli: 2, yerushalmi: 1 },
  fused_rank: null,
  sefaria: true,
  known: 'Pesachim 66a',
  known_he: 'בבלי פסחים סו ע״א',
  same_book: true,
  a_verse: verse(1, 'Numbers 9:2', 'וְיַעֲשׂוּ בְנֵי יִשְׂרָאֵל אֶת הַפָּסַח בְּמוֹעֲדוֹ'),
  b_verse: verse(2, 'Numbers 28:2', 'תִּשְׁמְרוּ לְהַקְרִיב לִי בְּמוֹעֲדוֹ'),
  sources: [
    { corpus: 'bavli', cite: 'Pesachim 66a:5', label: 'בבלי פסחים סו ע״א', url: 'https://www.sefaria.org/Pesachim.66a.5?lang=he' },
    { corpus: 'yerushalmi', cite: 'Jerusalem Talmud Pesachim 6:1:3', label: 'ירושלמי פסחים ו:א', url: 'https://www.sefaria.org/Jerusalem_Talmud_Pesachim.6.1.3?lang=he' },
  ],
}
// two paragraphs of one page: one label
const RANKED: CocitedPair = { ...PAIR, pair_id: 5, fused_rank: 7, sefaria: false, known: null, known_he: null, passages: 2, sources: [PAIR.sources[0], { ...PAIR.sources[0], cite: 'Pesachim 66a:7', url: 'https://www.sefaria.org/Pesachim.66a.7?lang=he' }] }
const PAIRS: CocitedPairs = { total: 2, offset: 0, limit: 20, corpus: null, fused: null, least: 1, known: false, between: false, book: null, unit: null, items: [PAIR, RANKED] }

const calls: string[] = []
function mockApi(data: CocitedResponse | null = DATA) {
  calls.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url, 'http://x')
      calls.push(u.pathname + u.search)
      if (u.pathname === '/api/cocited' && !data) return new Response(JSON.stringify({ detail: { code: 'stage_missing', stage: 'cocited', message: 'x' } }), { status: 503 })
      const body = u.pathname === '/api/cocited' ? data : u.pathname === '/api/cocited/pairs' ? PAIRS : null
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
            <Route path="/cocited" element={<CocitedPage />} />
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

describe('CocitedPage (DESIGN.md §16.94, D168)', () => {
  it('states the claim with both shuffles, the known pairs and the gold', async () => {
    mockApi()
    const { container } = renderAt('/cocited')
    expect(await screen.findByText(/71,101 citations in 29,964 passages; 11,285 of them cite two verses or more, which gives 27,873 pairs\./)).toBeTruthy()
    expect(screen.getByText(/In 18\.9% of the pairs, one verse has the other among the 50 verses most like it on the combined list\..* it is 0\.7%: p 0\.005 over 200 shuffles\./)).toBeTruthy()
    expect(screen.getByText('Dealt again inside each book only, so that every passage still cites the books it cites: 1.5%, p 0.005.')).toBeTruthy()
    expect(container.querySelector('#cc-claim + p .dv-verdict')?.textContent).toBe('Borne out')
    expect(screen.getByText('1 of 2 found.')).toBeTruthy()
    expect(screen.getByText('found · 3 passages')).toBeTruthy()
    expect(screen.getByText('not found: only in a passage left out as a list')).toBeTruthy()
    const known = screen.getByRole('link', { name: 'Numbers 9:2 ↔ Numbers 28:2' })
    expect(known.getAttribute('href')).toBe('/compare?a=v%3A1&b=v%3A2')
    // the gold: the three lists on each set, the pairs under them
    expect(screen.getByText(/On the dev books: 3,700 pairs \(both ways\) for 1,757 verses; Sefaria links 4\.0% of them as well\./)).toBeTruthy()
    const row = screen.getByRole('rowheader', { name: 'Fused' }).closest('tr')!
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['0.035', '0.092', '0.193'])
    expect(container.querySelector('#cc-gold ~ .table-wrap table, .table-wrap table')?.className).toBe('data-table')
    expect(screen.getByText('276 pairs')).toBeTruthy()
  })

  it('lists the pairs with both verses, their sources on Sefaria and a lead marked', async () => {
    mockApi()
    const { container } = renderAt('/cocited')
    const items = await vi.waitFor(() => {
      const li = container.querySelectorAll('.cc-pair')
      expect(li).toHaveLength(2)
      return li
    })
    const lead = items[0]
    expect(lead.querySelector('.cc-lead')?.textContent).toBe('not on the combined list')
    expect(lead.textContent).toContain('3 passages')
    expect(lead.textContent).toContain('also linked by Sefaria')
    expect(lead.textContent).toContain('named in advance (Pesachim 66a)')
    expect(lead.textContent).toContain('and 1 more') // three passages, two listed
    const src = lead.querySelectorAll('.cc-sources a')
    expect([...src].map((a) => a.textContent)).toEqual(['בבלי פסחים סו ע״א', 'ירושלמי פסחים ו:א'])
    expect(src[0].getAttribute('href')).toBe('https://www.sefaria.org/Pesachim.66a.5?lang=he')
    expect(src[0].getAttribute('lang')).toBe('he')
    expect(lead.querySelectorAll('.cc-sides p')).toHaveLength(2)
    expect(items[1].querySelector('.cc-lead')).toBeNull()
    expect(items[1].textContent).toContain('rank 7 on the combined list')
    expect(items[1].querySelectorAll('.cc-sources a')).toHaveLength(1)
    expect(items[1].querySelector('.cc-sources')?.textContent).toContain('בבלי פסחים סו ע״א ×2')
    expect(screen.getByText('2 pairs · page 1 of 1')).toBeTruthy()
  })

  it('filters through the address, and an address read back asks for the same list', async () => {
    mockApi()
    renderAt('/cocited')
    fireEvent.click(await screen.findByRole('radio', { name: 'Twice or more' }))
    fireEvent.click(screen.getByRole('radio', { name: 'No' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Cited in' }), { target: { value: 'midrash' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Two books only' }))
    expect(screen.getByTestId('loc').textContent).toBe('/cocited?least=2&fused=out&corpus=midrash&between=1')
    await vi.waitFor(() => expect(calls).toContain('/api/cocited/pairs?corpus=midrash&fused=out&least=2&between=true&limit=20&offset=0'))
    cleanup()
    mockApi()
    renderAt('/cocited?known=1&least=9&corpus=zohar&page=2')
    // an unknown corpus and count fall back; the page and the known filter are read
    await vi.waitFor(() => expect(calls).toContain('/api/cocited/pairs?known=true&limit=20&offset=20'))
  })

  it('says which passage the pairs are limited to, with the way back', async () => {
    mockApi()
    const { container } = renderAt('/cocited?unit=v%3A1')
    await vi.waitFor(() => expect(calls.some((c) => c.startsWith('/api/cocited/pairs?') && c.includes('unit=v%3A1'))).toBe(true))
    expect(container.querySelector('.unit-filter')?.textContent).toContain('Only those touching')
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByTestId('loc').textContent).toBe('/cocited')
  })

  it('says so when the stage did not run, and shows no gold without one', async () => {
    mockApi(null)
    renderAt('/cocited')
    expect(await screen.findByText('The verses cited together were not computed in this build (run bsim cocited).')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Verses cited together' })).toBeTruthy()
    cleanup()
    mockApi({ ...DATA, gold: null })
    renderAt('/cocited')
    await screen.findByRole('heading', { level: 2, name: 'The pairs' })
    expect(screen.queryByRole('heading', { level: 2, name: 'As a gold set' })).toBeNull()
  })

  it('runs in the Hebrew interface', async () => {
    mockApi()
    const { container } = renderAt('/cocited', 'he')
    expect(await screen.findByRole('heading', { level: 1, name: 'פסוקים שצוטטו יחד' })).toBeTruthy()
    expect(await screen.findByText('נמצאו 1 מתוך 2.')).toBeTruthy()
    await vi.waitFor(() => expect(container.querySelectorAll('.cc-pair')).toHaveLength(2))
    expect(container.querySelector('.cc-pair')?.textContent).toContain('במדבר ט:ב')
    expect(container.querySelector('.cc-lead')?.textContent).toBe('לא ברשימה המשולבת')
    expect(container.querySelector('.cc-pair')?.textContent).toContain('נקבע מראש (בבלי פסחים סו ע״א)')
    expect(container.querySelector('.cc-known li')?.textContent).toContain('בבלי פסחים סו ע״א')
    expect(screen.getByRole('rowheader', { name: 'משולב' })).toBeTruthy()
  })
})
