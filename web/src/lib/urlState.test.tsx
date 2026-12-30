// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, expect, test } from 'vitest'
import { useQueryParams } from './urlState'

afterEach(cleanup)

type Changes = Record<string, string | null>
function Control({ name, changes }: { name: string; changes: Changes }) {
  const [, update] = useQueryParams()
  return <button onClick={() => update(changes)}>{name}</button>
}
function Address() {
  const { search, hash } = useLocation()
  return <output>{search + hash}</output>
}

function show(path: string, controls: Record<string, Changes>) {
  render(
    <MemoryRouter initialEntries={[path]}>
      {Object.entries(controls).map(([name, changes]) => (
        <Control key={name} name={name} changes={changes} />
      ))}
      <Address />
    </MemoryRouter>,
  )
}
const click = (name: string) => screen.getByRole('button', { name }).click()
const address = () => screen.getByRole('status').textContent

test('a second change before the page redraws keeps the first (two controls, a slow machine)', () => {
  show('/laws?pair=1&page=2#v5', { laws: { view: 'laws', page: null }, code: { code: 'covenant' } })
  act(() => {
    click('laws')
    click('code') // still drawn with the old address
  })
  expect(address()).toBe('?pair=1&view=laws&code=covenant#v5')
})

test('a change after a redraw starts from the address shown', () => {
  show('/laws?pair=1', { laws: { view: 'laws' }, second: { view: null, pair: '2' } })
  act(() => click('laws'))
  expect(address()).toBe('?pair=1&view=laws')
  act(() => click('second'))
  expect(address()).toBe('?pair=2')
})
