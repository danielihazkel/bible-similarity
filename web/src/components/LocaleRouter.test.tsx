// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LocaleProvider } from '../context/Locale'
import { useLocale } from '../context/localeContext'
import { loadCatalog } from '../i18n'
import { LocaleRouter } from './LocaleRouter'

function Page() {
  const { locale, setLocale } = useLocale()
  return (
    <>
      <output>{`${locale} ${useLocation().pathname}`}</output>
      <button onClick={() => setLocale(locale === 'en' ? 'he' : 'en')}>switch</button>
      <Link to="/ruth/2">on</Link>
    </>
  )
}
function open(path: string) {
  window.history.replaceState(null, '', path)
  render(
    <LocaleProvider>
      <LocaleRouter>
        <Page />
      </LocaleRouter>
    </LocaleProvider>,
  )
}
const shown = () => screen.getByRole('status').textContent
const address = () => window.location.pathname + window.location.search + window.location.hash

beforeEach(async () => {
  localStorage.clear()
  await loadCatalog('he')
})
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe('the language in the address', () => {
  it('is the language of a viewer who has chosen none', () => {
    open('/en/psalms/14?mode=semantic')
    expect(shown()).toBe('en /psalms/14')
    expect(address()).toBe('/en/psalms/14?mode=semantic')
    expect(screen.getByRole('link').getAttribute('href')).toBe('/en/ruth/2')
    expect(localStorage.getItem('bsim.locale')).toBeNull()
    cleanup()
    open('/psalms/14')
    expect(shown()).toBe('he /psalms/14')
  })

  it('follows the switch in the same history entry, and the links with it', async () => {
    open('/psalms/14?k=20#v3')
    const entries = window.history.length
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(address()).toBe('/en/psalms/14?k=20#v3'))
    expect(window.history.length).toBe(entries)
    await waitFor(() => expect(screen.getByRole('link').getAttribute('href')).toBe('/en/ruth/2'))
    fireEvent.click(screen.getByRole('link'))
    await waitFor(() => expect(shown()).toBe('en /ruth/2'))
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(address()).toBe('/ruth/2'))
    expect(shown()).toBe('he /ruth/2')
  })

  it("gives way to a viewer's own choice", async () => {
    localStorage.setItem('bsim.locale', 'he')
    open('/en')
    expect(shown()).toBe('he /')
    await waitFor(() => expect(address()).toBe('/'))
    cleanup()
    localStorage.setItem('bsim.locale', 'en')
    open('/')
    await waitFor(() => expect(address()).toBe('/en'))
    expect(shown()).toBe('en /')
  })

  it('does not take a word that starts with en for English', () => {
    open('/enoch')
    expect(shown()).toBe('he /enoch')
  })
})
