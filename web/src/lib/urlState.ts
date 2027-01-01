// View state lives in the URL (DESIGN.md §11): /unit/v:123?mode=fused&k=20&exclude=neighbors
import { useCallback } from 'react'
import { type Location, useLocation, useNavigate, useSearchParams } from 'react-router'
import type { Exclude, Mode, UnitType } from '../api/types'
import { passageAt } from './address'

/** The modes every unit type has a list for (and discoveries). */
export const MODES: Mode[] = ['lexical', 'semantic', 'fused', 'structural', 'domain', 'syntax']
/** A verse also has its neighbours by chant (te'amim, §16.96). */
export const VERSE_MODES: Mode[] = [...MODES, 'teamim']
/** Free-text search has no morphology or word senses, so no structural or domain mode. */
export const SEARCH_MODES: Mode[] = ['lexical', 'semantic', 'fused']
export const K_OPTIONS = [10, 20, 50] as const
/** Search ranks past the stored lists (API: up to `serve.search.max_k`). */
export const SEARCH_K_OPTIONS = [10, 20, 50, 100, 200] as const
export const EXCLUDES: Exclude[] = ['neighbors', 'chapter', 'book', 'known']

export const DEFAULT_MODE: Mode = 'fused'
export const DEFAULT_K = 10

export function parseMode(v: string | null, modes: Mode[] = MODES): Mode {
  return modes.includes(v as Mode) ? (v as Mode) : DEFAULT_MODE
}

export function parseK(v: string | null, options: readonly number[] = K_OPTIONS): number {
  const k = Number(v)
  return options.includes(k) ? k : DEFAULT_K
}

/** 1-based page from a `page` parameter (anything invalid → 1). */
export function parsePage(v: string | null): number {
  const n = Number(v)
  return Number.isInteger(n) && n > 1 ? n : 1
}

/** Filters that `/similar` accepts for a unit type: neighbours / chapter are verse-only. */
export function allowedExcludes(type: UnitType): Exclude[] {
  return type === 'verse' ? EXCLUDES : ['book', 'known']
}

/**
 * `exclude` absent → the default (verses hide their ±2 neighbours, as in evaluation; larger
 * units hide nothing); `exclude=` → none. Unknown or inapplicable filters are dropped.
 */
export function parseExclude(v: string | null, type: UnitType): Exclude[] {
  if (v === null) return type === 'verse' ? ['neighbors'] : []
  const allowed = allowedExcludes(type)
  return EXCLUDES.filter((e) => allowed.includes(e) && v.split(',').includes(e))
}

/** The parts of the Tanakh, as `/api/books` names them. */
export const SECTIONS = ['Torah', 'Prophets', 'Writings'] as const
export const CLOSE = ['all', 'clear', 'strong'] as const
export const ORDERS = ['closest', 'canon'] as const

/** What a list of similar passages is narrowed to (D178): `in` (a part of the Tanakh or a book's
 * number), `close` and `order` in the address, each left out at its default. */
export interface ListFilters {
  within: string | undefined
  close: (typeof CLOSE)[number]
  order: (typeof ORDERS)[number]
}

export function parseWithin(v: string | null): string | undefined {
  return v !== null && (/^(torah|prophets|writings)$/.test(v) || /^([12]?\d|3[0-8])$/.test(v)) ? v : undefined
}

export function parseFilters(params: URLSearchParams): ListFilters {
  const one = <T extends string>(options: readonly T[], v: string | null) => options.find((o) => o === v) ?? options[0]
  return {
    within: parseWithin(params.get('in')),
    close: one(CLOSE, params.get('close')),
    order: one(ORDERS, params.get('order')),
  }
}

/** The change of parameters that sets some of the filters. */
export function filterChange(f: Partial<ListFilters>): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  if ('within' in f) out.in = f.within ?? null
  if (f.close) out.close = f.close === 'all' ? null : f.close
  if (f.order) out.order = f.order === 'closest' ? null : f.order
  return out
}

/** The default of a list's significance filter: Benjamini–Hochberg q ≤ 0.05. */
export const Q_DEFAULT = '0.05'

/**
 * A list's significance filter in the address (DESIGN.md §11): `q` absent is the default
 * (q ≤ 0.05), `q=<a list's second step>` (0.2, 0.5) the looser one, `q=all` everything. `legacy`:
 * older spellings of "all" that are still read (`rq=all`, `pq=all`, `all=1`).
 */
export function parseSignificance(params: URLSearchParams, second?: string, legacy: [string, string][] = []): { choice: string; maxQ: number | undefined } {
  const raw = params.get('q')
  const all = raw === 'all' || (raw === null && legacy.some(([k, v]) => params.get(k) === v))
  const choice = all ? 'all' : second !== undefined && raw === second ? second : Q_DEFAULT
  return { choice, maxQ: choice === 'all' ? undefined : Number(choice) }
}

/** The change of parameters that sets the filter (an older spelling is taken out with it). */
export function significanceChange(choice: string, legacy: [string, string][] = []): Record<string, string | null> {
  return { q: choice === Q_DEFAULT ? null : choice, ...Object.fromEntries(legacy.map(([k]) => [k, null])) }
}

/** The parameters last asked for from an address that is still the one drawn. The router redraws in
 * a transition, so on a slow machine a second control can be used before the first one's change is
 * on the page: it starts from here, not from what is drawn, or it would undo the first. */
const asked = new WeakMap<Location, URLSearchParams>()

/** Read and update a set of query parameters, replacing the history entry for toggles. The hash
 * stays (the router's own setter drops it): the verse the reader landed on (`#v…`) is still in the
 * address after a layer is switched. */
export function useQueryParams() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const update = useCallback(
    (changes: Record<string, string | null>, replace = true) => {
      const next = new URLSearchParams(asked.get(location) ?? location.search)
      for (const [k, v] of Object.entries(changes)) {
        if (v === null) next.delete(k)
        else next.set(k, v)
      }
      asked.set(location, next)
      const search = next.toString()
      navigate({ search: search ? `?${search}` : '', hash: location.hash }, { replace })
    },
    [navigate, location],
  )
  return [params, update] as const
}

/** The passage the address names, or nothing when it names none. */
export const usePassageId = (): string | undefined => passageAt(useLocation().pathname)?.id

/** A whole number kept in one query parameter (a selection: a cluster, a chapter, a place). Set
 * with a new history entry, so Back undoes it; `undefined` removes it. */
export function useIntParam(name: string) {
  const [params, update] = useQueryParams()
  const raw = params.get(name)
  const n = raw === null ? NaN : Number(raw)
  const value = Number.isInteger(n) ? n : undefined
  const set = useCallback((v: number | undefined) => update({ [name]: v === undefined ? null : String(v) }, false), [name, update])
  return [value, set] as const
}

/** The open `<details>` of a page in one `open` parameter (comma-separated ids), so a section
 * opened by hand stays open on Back and in a shared link: `{...openProps('help')}`. */
export function useOpenSections() {
  const [params, update] = useQueryParams()
  const open = new Set((params.get('open') ?? '').split(',').filter(Boolean))
  return (id: string) => ({
    open: open.has(id),
    onToggle: (e: { currentTarget: HTMLDetailsElement }) => {
      const now = e.currentTarget.open
      if (now === open.has(id)) return
      const next = new Set(open)
      if (now) next.add(id)
      else next.delete(id)
      update({ open: next.size ? [...next].sort().join(',') : null })
    },
  })
}
