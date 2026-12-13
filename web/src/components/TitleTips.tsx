import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { byTouch, CONTROL, titleOf } from '../lib/titleTip'
import '../styles/components/Term.css'
import '../styles/components/TitleTips.css'

/**
 * Under a finger nothing hovers, so a tooltip is never seen. A tap on text or on a drawing's mark
 * that carries one shows it in a popover beside the tap; the next tap, a scroll or Escape closes
 * it, and so does another page (the layout keys this component by the page's path). A control keeps its tap, its label being on screen; a word of the text does
 * both, opening its panel and saying here what its layers mark on it (M182, DESIGN.md §11).
 */
export function TitleTips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null
      // a word of the text keeps its click (its panel) and still says its layers' notes here
      const control = el?.closest(CONTROL)
      const text = byTouch(e) && el && (!control || control.matches('[data-word]')) ? titleOf(el) : null
      setTip(text ? { text, x: e.clientX, y: e.clientY } : null)
    }
    const close = () => setTip(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, { passive: true, capture: true })
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, { capture: true })
    }
  }, [])
  // beside the tap (under it, or over it near the foot), never past an edge
  useLayoutEffect(() => {
    const el = box.current
    if (!tip || !el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    el.style.left = `${Math.max(8, Math.min(tip.x - w / 2, window.innerWidth - w - 8))}px`
    el.style.top = `${tip.y + 16 + h > window.innerHeight && tip.y - 16 - h > 0 ? tip.y - 16 - h : tip.y + 16}px`
  }, [tip])
  return (
    <div ref={box} role="status" className={`term-tip title-tip${tip ? ' open' : ''}`} data-nocsv="">
      {tip?.text}
    </div>
  )
}
