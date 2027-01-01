// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { LocaleProvider } from '../context/Locale'
import { TextModeProvider } from '../context/TextMode'
import { Layout } from './Layout'

// Layout reads what the server offers (useServer: /meta, not served here, so everything is on)
const render = (ui: ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)

function Location() {
  const l = useLocation()
  return <output data-testid="loc">{l.pathname}</output>
}

function renderAt(path: string) {
  return render(
    <TextModeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="*" element={<Location />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </TextModeProvider>,
  )
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('Layout navigation', () => {
  it('groups pages into menus that open, navigate and close', async () => {
    const { container } = renderAt('/')
    const parallels = screen.getByRole('button', { name: /Parallels/ })
    expect(parallels.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(parallels)
    expect(parallels.getAttribute('aria-expanded')).toBe('true')
    expect(container.querySelector('.nav-group.open')?.textContent).toContain('Sequences')
    fireEvent.click(screen.getByRole('link', { name: /Sequences/ }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/sequences'))
    // navigation closes the menu and marks its group as the active one
    expect(parallels.getAttribute('aria-expanded')).toBe('false')
    expect(parallels.className).toContain('active')
  })

  it('closes a menu on Escape and on an outside click', () => {
    renderAt('/')
    const patterns = screen.getByRole('button', { name: /Patterns/ })
    fireEvent.click(patterns)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(patterns.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(patterns)
    fireEvent.mouseDown(document.body)
    expect(patterns.getAttribute('aria-expanded')).toBe('false')
  })

  it('lays out big groups in two columns, Patterns under its four headings', () => {
    const { container } = renderAt('/')
    expect(container.querySelector('#menu-overview')?.classList.contains('wide')).toBe(true)
    expect(container.querySelector('#menu-parallels')?.classList.contains('wide')).toBe(true) // 11 with the law codes (M166)
    const patterns = container.querySelector('#menu-patterns')!
    expect(patterns.classList.contains('sectioned')).toBe(true)
    const lists = [...patterns.querySelectorAll('ul')]
    expect(lists.map((l) => document.getElementById(l.getAttribute('aria-labelledby')!)?.textContent)).toEqual([
      'Poetry and form',
      'Words and names',
      'Letters and numbers',
      'Narrative',
    ])
    expect(lists.reduce((n, l) => n + l.querySelectorAll('a').length, 0)).toBe(35) // the main line (M164), the prophetic forms (M165), spelling (M180), the accents (M181)
  })

  it('opens the current page’s group with the phone menu', () => {
    renderAt('/chronology')
    const patterns = screen.getByRole('button', { name: /Patterns/ })
    expect(patterns.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: /Menu/ }))
    expect(patterns.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: /Parallels/ }).getAttribute('aria-expanded')).toBe('false')
    fireEvent.mouseDown(document.body) // a tap elsewhere in the phone menu leaves it open
    expect(patterns.getAttribute('aria-expanded')).toBe('true')
  })

  it('toggles the narrow-screen menu', () => {
    const { container } = renderAt('/map')
    const toggle = screen.getByRole('button', { name: /Menu/ })
    expect(container.querySelector('#main-nav')?.className).not.toContain('open')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(container.querySelector('#main-nav')?.className).toContain('open')
    expect(screen.getByRole('button', { name: /Overview/ }).className).toContain('active')
  })

  it('closes the phone menu on Escape, an open group first (M167)', async () => {
    const { container } = renderAt('/map')
    const toggle = screen.getByRole('button', { name: /Menu/ })
    const overview = screen.getByRole('button', { name: /Overview/ })
    fireEvent.click(toggle)
    expect(overview.getAttribute('aria-expanded')).toBe('true') // the current page's group
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(overview.getAttribute('aria-expanded')).toBe('false'))
    expect(toggle.getAttribute('aria-expanded')).toBe('true') // the menu itself is still open
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('false'))
    expect(container.querySelector('#main-nav')?.className).not.toContain('open')
    expect(document.activeElement).toBe(toggle)
  })
})

describe('Interface language', () => {
  function renderLocalized(path: string) {
    return render(
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="*" element={<h1>שלום</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </LocaleProvider>,
    )
  }

  it('is Hebrew and right to left by default', () => {
    renderLocalized('/')
    expect(screen.getByRole('link', { name: 'עיון' })).toBeTruthy()
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('he')
  })

  it('switches in the bar itself, and remembers the choice', async () => {
    renderLocalized('/')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('link', { name: 'Browse' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'English' })).toBeNull()
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem('bsim.locale')).toBe('en')
    cleanup()
    // a new visit starts in English
    renderLocalized('/')
    expect(screen.getByRole('link', { name: 'Browse' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))
    expect(screen.getByRole('link', { name: 'עיון' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /מקבילות/ })).toBeTruthy()
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('he')
    expect(localStorage.getItem('bsim.locale')).toBe('he')
    await waitFor(() => expect(document.title).toBe('שלום · מקבילות בתנ״ך'))
  })

  it('ignores an unknown stored language', () => {
    localStorage.setItem('bsim.locale', 'fr')
    renderLocalized('/')
    expect(screen.getByRole('link', { name: 'עיון' })).toBeTruthy()
  })
})
