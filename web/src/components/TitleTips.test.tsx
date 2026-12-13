// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { titleOf } from '../lib/titleTip'
import { TitleTips } from './TitleTips'

afterEach(cleanup)

/** A click as a finger, a mouse or a key makes it (jsdom has no pointer events of its own). */
function click(el: Element, pointerType: string | undefined) {
  const e = new MouseEvent('click', { bubbles: true, clientX: 100, clientY: 50 })
  if (pointerType !== undefined) Object.defineProperty(e, 'pointerType', { value: pointerType })
  fireEvent(el, e)
}

const page = (
  <>
    <span title="Fused score">0.500</span>
    <button type="button" title="A connection worth recording">
      Real
    </button>
    <a href="/x" title="Side-by-side comparison">
      Compare
    </a>
    <span role="button" data-word="" title="Leitwort: 2 times here">
      אלהים
    </span>
    <p>plain</p>
    <svg>
      <title>The whole drawing</title>
      <g>
        <title>Genesis: 2 verses</title>
        <rect data-testid="mark" width="10" height="10" />
      </g>
      <rect data-testid="bare" width="10" height="10" />
    </svg>
    <TitleTips />
  </>
)

const tip = () => document.querySelector('.title-tip.open')?.textContent ?? null

describe('TitleTips (M182)', () => {
  it('shows a tooltip’s text where a finger taps, and closes on the next tap', () => {
    render(page)
    click(screen.getByText('0.500'), 'touch')
    expect(tip()).toBe('Fused score')
    expect(screen.getByRole('status').textContent).toBe('Fused score')
    click(screen.getByText('plain'), 'touch')
    expect(tip()).toBeNull()
    click(screen.getByText('0.500'), 'pen')
    expect(tip()).toBe('Fused score')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(tip()).toBeNull()
    click(screen.getByText('0.500'), 'touch')
    fireEvent.scroll(window)
    expect(tip()).toBeNull()
  })

  it('leaves a mouse its hover and a key its click', () => {
    render(page)
    click(screen.getByText('0.500'), 'mouse')
    expect(tip()).toBeNull()
    click(screen.getByText('0.500'), '')
    expect(tip()).toBeNull()
    // a browser that does not say what clicked, and no `matchMedia` to ask: nothing
    click(screen.getByText('0.500'), undefined)
    expect(tip()).toBeNull()
  })

  it('leaves a control its tap, but a word of the text says its layers’ notes', () => {
    render(page)
    click(screen.getByText('Real'), 'touch')
    expect(tip()).toBeNull()
    click(screen.getByText('Compare'), 'touch')
    expect(tip()).toBeNull()
    click(screen.getByText('אלהים'), 'touch')
    expect(tip()).toBe('Leitwort: 2 times here')
  })

  it('reads a drawing’s mark, not the drawing’s own name', () => {
    render(page)
    click(screen.getByTestId('mark'), 'touch')
    expect(tip()).toBe('Genesis: 2 verses')
    click(screen.getByTestId('bare'), 'touch')
    expect(tip()).toBeNull()
    expect(titleOf(null)).toBeNull()
  })
})
