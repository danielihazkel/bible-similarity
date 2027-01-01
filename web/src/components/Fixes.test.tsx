// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Verse } from '../api/types'
import { TextModeProvider } from '../context/TextMode'
import { ExportCsv } from './ExportCsv'
import { ScoreBreakdown } from './ScoreBreakdown'
import { HebrewText } from './HebrewText'
import { Layout } from './Layout'
import { EmptyList, Pager } from './Pager'

function Location() {
  const l = useLocation()
  return <output data-testid="loc">{l.pathname + l.search}</output>
}

afterEach(cleanup)

describe('Pager', () => {
  it('jumps to a typed page, clamped to the range', () => {
    const onPage = vi.fn()
    render(<Pager page={2} pages={9} onPage={onPage} />)
    const box = screen.getByLabelText('Page (of 9)')
    expect(box.getAttribute('aria-current')).toBe('page')
    fireEvent.change(box, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onPage).toHaveBeenCalledWith(9)
  })

  it('offers the last page when the URL points past the end', async () => {
    render(
      <MemoryRouter initialEntries={['/x?page=999']}>
        <Routes>
          <Route
            path="/x"
            element={
              <EmptyList total={120} limit={50}>
                Nothing.
              </EmptyList>
            }
          />
        </Routes>
        <Location />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Page 999 is past the end of this list \(3 pages\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Go to the last page' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/x?page=3'))
  })

  it('keeps the list message when the list is empty', () => {
    render(
      <MemoryRouter>
        <EmptyList total={0} limit={50}>
          Nothing matches.
        </EmptyList>
      </MemoryRouter>,
    )
    expect(screen.getByText('Nothing matches.')).toBeTruthy()
  })
})

describe('ExportCsv', () => {
  it('links the full export with the filters but not the page', () => {
    render(<ExportCsv filename="x.csv" rows={() => []} all={{ list: 'phrases', params: { book: 3, limit: 50, offset: 100 } }} />)
    expect(screen.getByRole('link', { name: 'Export all (CSV)' }).getAttribute('href')).toBe('/api/export/phrases.csv?book=3')
  })
})

describe('HebrewText', () => {
  it('is one tab stop per verse; arrow keys move between words', () => {
    const v: Verse = { verse_id: 0, book_id: 0, chapter: 1, verse: 1, ref: 'x', ref_he: 'הפניה', text_display: '', display_tokens: ['א', 'ב', 'ג'], ketiv_note: null }
    render(
      <TextModeProvider>
        <HebrewText verse={v} onWordClick={() => {}} />
      </TextModeProvider>,
    )
    const words = screen.getAllByRole('button')
    expect(words.map((w) => w.tabIndex)).toEqual([0, -1, -1])
    words[0].focus()
    fireEvent.keyDown(words[0], { key: 'ArrowLeft' }) // next word in right-to-left reading
    expect(document.activeElement).toBe(words[1])
    fireEvent.keyDown(words[1], { key: 'End' })
    expect(document.activeElement).toBe(words[2])
  })
})

describe('Layout accessibility', () => {
  it('has a skip link, a copy-link button (in the Display menu), and titles the page after its heading', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TextModeProvider>
          <MemoryRouter initialEntries={['/a']}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/a" element={<h1>First page</h1>} />
                <Route path="/b" element={<h1>Second page</h1>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TextModeProvider>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe('#main')
    await waitFor(() => expect(document.title).toBe('First page · Tanakh Similarity'))
    fireEvent.click(screen.getByRole('button', { name: /Display/ }))
    expect(screen.getByRole('button', { name: /Copy link/ })).toBeTruthy()
  })
})

describe('ScoreBreakdown', () => {
  const hit = { score: 0.05, lex_score: 3, lex_rank: 2, sem_score: null, sem_rank: null, phr_score: 21, phr_rank: 1 }
  const close = { level: 'much' as const, share: 0.614, meaning: 0.1, words: [{ lemma: '7225', he_lemma: 'רֵאשִׁית' }] }
  const show = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>).container

  it('says how close a hit is in a word, and what that rests on', () => {
    const c = show(<ScoreBreakdown hit={{ ...hit, close }} mode="fused" />)
    expect(c.querySelector('summary')!.textContent).toBe('Much shared wording')
    expect(c.textContent).toContain('Wording in common: 61%')
    expect(c.querySelector('a')!.getAttribute('href')).toBe('/lemma/7225')
    expect(c.querySelector('details')!.open).toBe(false) // the score itself is inside
    expect(c.querySelector('.score')!.textContent).toBe('0.050')
  })

  it('has the details alone where a type has no levels', () => {
    const c = show(<ScoreBreakdown hit={{ ...hit, close: null }} mode="semantic" />)
    expect(c.querySelector('summary')!.textContent).toBe('Details')
    expect(c.textContent).not.toContain('in common')
  })

  it('shows the phrase rank only where the fused list has the phrase list', () => {
    expect(show(<ScoreBreakdown hit={hit} mode="fused" />).querySelectorAll('.rankbar')).toHaveLength(2)
    const bars = show(<ScoreBreakdown hit={hit} mode="fused" phrases />).querySelectorAll('.rankbar')
    expect(bars).toHaveLength(3)
    expect(bars[2].textContent).toBe('By shared phrases1 of 50')
    expect(bars[1].textContent).toContain('not in the top 50')
    expect(show(<ScoreBreakdown hit={hit} mode="lexical" phrases />).querySelectorAll('.rankbar')).toHaveLength(0)
  })
})
