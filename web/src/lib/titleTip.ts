// What a tap says where nothing hovers (components/TitleTips.tsx; M182).

// what a tap already does something to: its tooltip stays the mouse's
export const CONTROL = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="option"]'

/** The tooltip an element or one of its ancestors carries: a `title` attribute, or the `<title>`
 * of a drawing's mark (the drawing's own title, on the outer `<svg>`, is its name and not a tip). */
export function titleOf(el: Element | null): string | null {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const attr = n.getAttribute('title')?.trim()
    if (attr) return attr
    if (n instanceof SVGElement && n.tagName !== 'svg') {
      const child = [...n.children].find((c) => c.tagName === 'title')
      const text = child?.textContent?.trim()
      if (text) return text
    }
  }
  return null
}

/** Whether a click came from a finger or a pen. A browser that does not say (an older Safari's
 * click is a plain mouse event) is asked whether anything hovers at all. */
export function byTouch(e: MouseEvent): boolean {
  const kind = (e as PointerEvent).pointerType
  if (kind) return kind !== 'mouse'
  if (kind === '') return false // a key's click
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches
}
