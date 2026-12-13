import { type RefObject, useEffect, useState, useSyncExternalStore } from 'react'

/** Whether a media query holds, kept up to date. False where there is no `matchMedia` (tests). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const q = window.matchMedia(query)
      q.addEventListener('change', notify)
      return () => q.removeEventListener('change', notify)
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  )
}

/** A phone's width: where the top bar is a menu and a page's panels fold (global.css, 720px). */
export const NARROW = '(max-width: 720px)'

/** Under a finger: no fine pointer to aim with (the touch rules of global.css). */
export const COARSE = '(pointer: coarse)'

/** The least a finger's target measures, in CSS pixels (global.css `--target`). */
export const TARGET = 24

/**
 * How many of a drawing's units one CSS pixel covers: its viewBox width `w` over the width it is
 * drawn at, never under 1. A drawing laid out for a desktop is drawn at a third of its size on a
 * phone, and its labels with it; sized by this, they keep their size on screen (M182). 1 until
 * measured, and where the drawing is at least as wide as its viewBox.
 */
export function useDrawingScale(ref: RefObject<Element | null>, w: number): number {
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const width = el.getBoundingClientRect().width
      if (width > 0) setK(Math.max(1, w / width))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, w])
  return k
}
