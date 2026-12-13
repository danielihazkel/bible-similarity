import type { Page } from '@playwright/test'

// The rules of a touch phone (M182, DESIGN.md §11), checked in the page on every route. The
// full audit, with what these rules do not fail (tooltips, wide tables, the bars' heights), is
// scripts/touch-audit.mjs.

/**
 * One line per fault of the page as a finger meets it:
 * - the page scrolls sideways;
 * - something is shown past a side edge and no sideways scroll brings it in (a drawing that is
 *   dragged, the family tree's canvas, is its own scroller);
 * - a control measures under 24 CSS px one way. A link in a sentence is left to its line (WCAG
 *   2.5.8's exception), a word of the scripture is a word in its line, and a drawing's marks
 *   are the drawing's (they have their own room around them, and a table beside them);
 * - a field's text is under 16px (iOS zooms the page when such a field is focused).
 */
export function touchFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const cls = (el: Element) => (el.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean)
    const name = (el: Element) => el.tagName.toLowerCase() + cls(el).slice(0, 2).map((c) => '.' + c).join('')
    const place = (el: Element) => {
      let p = el.parentElement
      while (p && !cls(p).length && p !== document.body) p = p.parentElement
      return (p && p !== document.body ? name(p) + ' ' : '') + name(el)
    }
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect()
      return r.width >= 2 && r.height >= 2 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    }
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX
        if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true
      }
      return false
    }
    const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24)
    const faults = new Set<string>()
    const over = document.documentElement.scrollWidth - vw
    if (over > 1) faults.add(`the page scrolls sideways by ${over}px`)

    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.gt-viewport') || (el.closest('svg') && el.tagName !== 'svg')) continue
      const own = el.tagName === 'svg' || el.matches('img, button, input, select, a[href]') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
      if (!own || !shown(el)) continue
      const r = el.getBoundingClientRect()
      if (r.right <= vw + 1 && r.left >= -1) continue
      if (r.right <= 0 || r.left >= vw) {
        // wholly off the screen: a menu or a skip link that waits there
        const pos = getComputedStyle(el).position
        if (pos === 'fixed' || pos === 'absolute' || el.closest('[aria-hidden="true"], [hidden], [inert]')) continue
      }
      if (!scrolls(el)) faults.add(`cut off at the side: ${place(el)} “${text(el)}”`)
    }

    const CONTROL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch], [role=option], [role=menuitem], [role=radio]'
    for (const el of document.querySelectorAll<HTMLElement>(CONTROL)) {
      if (!shown(el) || (el as HTMLButtonElement).disabled || el.closest('.he') || el.closest('svg')) continue
      const box = el.matches('input, select') ? (el.closest('label') ?? el) : el
      const r = box.getBoundingClientRect()
      if (r.width >= 23.5 && r.height >= 23.5) continue
      const line = el.parentElement
      const inSentence = getComputedStyle(el).display === 'inline' && line && [...line.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').replace(/[\s·,;:.()|/–—-]/g, '').length > 1)
      if (!inSentence) faults.add(`a target of ${Math.round(r.width)} × ${Math.round(r.height)}px: ${place(el)} “${text(el) || el.getAttribute('aria-label') || ''}”`)
    }

    for (const el of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]), select, textarea')) {
      const px = parseFloat(getComputedStyle(el).fontSize)
      if (shown(el) && px < 16) faults.add(`a field at ${px}px: ${place(el)}`)
    }
    return [...faults]
  })
}
