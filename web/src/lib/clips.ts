// The front page's clips (D173): short silent recordings of the site, made by `scripts/clips.mjs`
// into `assets/clips/`, one per language and size. `clips.json` has when each step begins. A clip
// that is not there (not recorded yet) is left out, and its steps are read without it.
import type { Locale } from '../i18n'
import TIMES from '../assets/clips/clips.json'

export type ClipName = 'similar' | 'compare' | 'layers' | 'tree' | 'map'
export type ClipSize = 'wide' | 'narrow'

export interface ClipFile {
  video: string
  poster: string | undefined
  steps: number[] // when each step begins, in seconds
}

const FILES = import.meta.glob('../assets/clips/*.{mp4,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

/** The size a clip was recorded at, in CSS pixels (`SIZES` of the recorder): the tree and the map
 * open their panel beside them from a wider window on. */
export const clipSize = (name: ClipName, size: ClipSize): { w: number; h: number } =>
  size === 'narrow' ? { w: 390, h: 600 } : name === 'tree' || name === 'map' ? { w: 960, h: 600 } : { w: 900, h: 560 }

export function clipFile(name: ClipName, locale: Locale, size: ClipSize): ClipFile | undefined {
  const key = `${name}.${locale}.${size}`
  const video = FILES[`../assets/clips/${key}.mp4`]
  if (!video) return undefined
  return { video, poster: FILES[`../assets/clips/${key}.webp`], steps: (TIMES as Record<string, number[]>)[key] ?? [] }
}

/** The step on screen at a time (0-based). */
export function stepAt(steps: number[], time: number): number {
  let at = 0
  steps.forEach((s, i) => {
    if (time >= s) at = i
  })
  return at
}

/** Whether a clip may start by itself: not where less motion or less data was asked for. */
export function mayAutoplay(): boolean {
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
  return !still && !saving
}
