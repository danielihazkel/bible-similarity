// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SpellingClaim, SpellingLemmaDetail, SpellingLemmas, SpellingResponse } from '../api/types'
import { LocaleProvider } from '../context/Locale'
import type { Locale } from '../i18n'
import { SpellingPage } from './SpellingPage'

const CLAIM: SpellingClaim = {
  early_full: 0.3254, late_full: 0.5291, difference: 0.2037, null_mean: 0.0891, null_max: 0.1011, p: 0.000999, holds: true,
  occurrences: 32806, early_n: 25520, late_n: 7286, forms: 1782, forms_both: 797,
} // prettier-ignore
const DATA: SpellingResponse = {
  words: 295480,
  forms: 33682,
  two_ways: 2169,
  occurrences: 52266,
  full: 20566,
  lemmas: 1155,
  claim: CLAIM,
  rest: { ...CLAIM, early_full: 0.3359, late_full: 0.5269 },
  shuffles: 1000,
  alpha: 0.05,
  known: [
    { lemma: '1732', spare: 'דוד', fuller: 'דויד', book_ids: [7, 8], side: 'spare', expected: null, n: 672, full: 3, share: 0.0045, holds: true },
    { lemma: '3389', spare: 'ירושלם', fuller: 'ירושלים', book_ids: [], side: null, expected: 5, n: 643, full: 4, share: null, holds: false },
  ],
  known_holds: false,
  synoptic: { pairs: 297, later_fuller: 262, earlier_fuller: 35, p: 3.8e-44, tested: true, holds: true },
  parallel_pairs: 483,
  parallels: [{ a_book: 8, b_book: 37, pairs: 134, a_fuller: 10, b_fuller: 124 }],
  books: [
    { book_id: 0, n: 2000, full: 500 },
    { book_id: 37, n: 1000, full: 600 },
  ],
  early: [0],
  late: [37],
  gap_min: 10,
}
const LEMMAS: SpellingLemmas = {
  total: 2,
  offset: 0,
  limit: 25,
  order: 'n',
  q: null,
  items: [
    { lemma: '3808', spare: 'לא', fuller: 'לוא', forms: 1, n: 4890, full: 40, early_n: 2138, early_full: 9, late_n: 343, late_full: 0 },
    { lemma: '1732', spare: 'דוד', fuller: 'דויד', forms: 1, n: 1075, full: 286, early_n: 672, early_full: 3, late_n: 272, late_full: 272 },
  ],
}
const DAVID: SpellingLemmaDetail = {
  lemma: '1732',
  spare: 'דוד',
  fuller: 'דויד',
  n: 1075,
  full: 286,
  forms: [
    { form_id: 163, morph: 'Np', form: 'דוד', full: false, n: 789, early: 669, late: 0 },
    { form_id: 163, morph: 'Np', form: 'דויד', full: true, n: 286, early: 3, late: 272 },
  ],
  books: [
    { book_id: 0, n: 5, full: 0 },
    { book_id: 37, n: 187, full: 187 },
  ],
}
const BOOKS = [
  { book_id: 0, name: 'Genesis', he_name: 'בראשית' },
  { book_id: 7, name: 'I Samuel', he_name: 'שמואל א' },
  { book_id: 8, name: 'II Samuel', he_name: 'שמואל ב' },
  { book_id: 37, name: 'I Chronicles', he_name: 'דברי הימים א' },
]

const calls: string[] = []
function mockApi(data: SpellingResponse | null = DATA) {
  calls.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = new URL(url, 'http://x')
      calls.push(u.pathname + u.search)
      if (u.pathname === '/api/spelling' && !data) return new Response(JSON.stringify({ detail: { code: 'stage_missing', stage: 'spelling', message: 'x' } }), { status: 503 })
      const body =
        u.pathname === '/api/spelling' ? data : u.pathname === '/api/spelling/lemmas' ? LEMMAS : u.pathname === '/api/spelling/lemma/1732' ? DAVID : u.pathname === '/api/books' ? BOOKS : null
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
            <Route path="/spelling" element={<SpellingPage />} />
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

describe('SpellingPage (DESIGN.md §16.95, D169)', () => {
  it('states the claim with its shuffle, the known answers and the parallel verses', async () => {
    mockApi()
    const { container } = renderAt('/spelling')
    expect(await screen.findByText(/295,480 Hebrew words in 33,682 forms; 2,169 forms are written two ways, 52,266 times in all, 39\.3% of them full\./)).toBeTruthy()
    expect(screen.getByText(/the late books write 52\.9% full and the early ones 32\.5%: 20\.4 points apart\..*the gap is 8\.9 points on average \(p < 0\.001 over 1,000 shuffles\)/)).toBeTruthy()
    expect(container.querySelector('#spl-claim + p .dv-verdict')?.textContent).toBe('Borne out')
    expect(await screen.findByText('Early: Genesis. Late: I Chronicles.')).toBeTruthy()
    expect(screen.getByText(/Without the words of the known answers below \(דוד among them\): 52\.7% against 33\.6%, p < 0\.001\./)).toBeTruthy()
    expect(screen.getByText('1 of 2 as expected.')).toBeTruthy()
    expect(screen.getByText('in I Samuel, II Samuel: 3 of 672 full (expected: mostly defective): as expected')).toBeTruthy()
    expect(screen.getByText('4 full spellings in the whole Bible (the Masorah counts 5): not as expected')).toBeTruthy()
    expect(screen.getByText(/\(483 words in all\), Chronicles has the fuller one in 262 of the 297 it shares with Samuel and Kings \(sign test p < 0\.001\)\./)).toBeTruthy()
    // the books, the early and the late marked
    const row = (await screen.findByRole('rowheader', { name: /^I Chronicles\s*·\s*late$/ })).closest('tr')!
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['1,000', '60.0%'])
  })

  it('lists the words written two ways and opens one through the address', async () => {
    mockApi()
    const { container } = renderAt('/spelling')
    const open = await screen.findByRole('button', { name: 'The spellings of דוד / דויד' })
    const row = open.closest('tr')!
    expect([...row.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['1', '26.6% of 1,075', '0.4% of 672', '100.0% of 272'])
    expect(container.querySelector('table.spl-words')?.className).toContain('data-table')
    fireEvent.click(open)
    expect(screen.getByTestId('loc').textContent).toBe('/spelling?lemma=1732')
    const detail = await screen.findByRole('region', { name: /דוד \/ דויד/ })
    expect(detail.querySelector('a')?.getAttribute('href')).toBe('/lemma/1732')
    const forms = [...detail.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map((r) => r.textContent)
    expect(forms).toEqual(['דודdefectiveNp7896690', 'דוידfullNp2863272'])
    expect(detail.querySelectorAll('table')[1].textContent).toContain('I Chronicles187187')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByTestId('loc').textContent).toBe('/spelling')
  })

  it('orders and searches through the address', async () => {
    mockApi()
    renderAt('/spelling')
    fireEvent.click(await screen.findByRole('radio', { name: 'Fuller in the late books' }))
    expect(screen.getByTestId('loc').textContent).toBe('/spelling?order=gap')
    await vi.waitFor(() => expect(calls).toContain('/api/spelling/lemmas?order=gap&limit=25&offset=0'))
    expect(screen.getByText('Only words written at least 10 times in the early books and in the late ones.')).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox', { name: 'A spelling' }), { target: { value: ' דויד ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(new URLSearchParams(screen.getByTestId('loc').textContent!.split('?')[1]).get('q')).toBe('דויד')
    await vi.waitFor(() => expect(calls.some((c) => c.startsWith('/api/spelling/lemmas?order=gap&q='))).toBe(true))
  })

  it('says so when the stage did not run', async () => {
    mockApi(null)
    renderAt('/spelling')
    expect(await screen.findByText('The spellings were not computed in this build (run bsim spelling).')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Full and defective spelling' })).toBeTruthy()
  })

  it('runs in the Hebrew interface', async () => {
    mockApi()
    renderAt('/spelling?lemma=1732', 'he')
    expect(await screen.findByRole('heading', { level: 1, name: 'כתיב מלא וכתיב חסר' })).toBeTruthy()
    expect(await screen.findByText('1 מתוך 2 כצפוי.')).toBeTruthy()
    expect(await screen.findByText('מוקדמים: בראשית. מאוחרים: דברי הימים א.')).toBeTruthy()
    const detail = await screen.findByRole('region', { name: /דוד \/ דויד/ })
    expect(detail.textContent).toContain('מלא')
    expect(detail.textContent).toContain('חסר')
  })
})
