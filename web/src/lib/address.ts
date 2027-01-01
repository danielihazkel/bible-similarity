// The readable addresses (DESIGN.md §11, D174): a unit id <-> the path that names it.
//
//   v:15291   psalms/14/1       a verse
//   c:26:14   psalms/14         a chapter
//   s:1       genesis/1/1-5     a paragraph; over two chapters genesis/1/29-2.3
//   p:Noach   parasha/noach
//
// `src/bsim/api/addresses.py` is the server's half of the same scheme and sends it as `/api/canon`.
// Until that answer is here (`setCanon`) a link has the older form, `/unit/<id>`, which both the
// server and `App.tsx` send on to the readable one.

import type { Canon } from '../api/types'

export const CANON_KEY = 'bsim.canon'
const WAIT_MS = 3000

interface Index {
  canon: Canon
  starts: number[][] // the first verse id of each chapter, by book and chapter − 1 (−1: no such chapter)
  bookOf: Map<string, number>
  chapters: { first: number; book: number; chapter: number }[] // in the order of the text
  spans: [number, number][] // the paragraphs' first and last verse
  spanAt: Map<string, number>
  parashaOf: Map<string, string>
  slugOf: Map<string, string>
}
let index: Index | undefined

const isCanon = (c: unknown): c is Canon => {
  const x = c as Canon | null
  return !!x && Array.isArray(x.books) && Array.isArray(x.pericopes) && Array.isArray(x.parashot)
}

/** Give the addresses what they are built from; `undefined` (a test) takes it away. */
export function setCanon(canon: Canon | undefined): void {
  if (!canon) {
    index = undefined
    return
  }
  let at = 0
  const chapters: Index['chapters'] = []
  const starts = canon.books.map((b, book) =>
    b.verses.map((n, i) => {
      if (n === 0) return -1
      chapters.push({ first: at, book, chapter: i + 1 })
      at += n
      return at - n
    }),
  )
  at = 0
  const spans = canon.pericopes.map((n): [number, number] => {
    at += n
    return [at - n, at - 1]
  })
  index = {
    canon,
    starts,
    bookOf: new Map(canon.books.map((b, i) => [b.slug, i])),
    chapters,
    spans,
    spanAt: new Map(spans.map(([a, b], i) => [`${a}-${b}`, i + 1])),
    parashaOf: new Map(canon.parashot.map((p) => [p.slug, p.unit_id])),
    slugOf: new Map(canon.parashot.map((p) => [p.unit_id, p.slug])),
  }
}

/** Before the first render: the canon kept from the last visit at once, the server's otherwise (it
 * is asked either way, and kept for the next visit). Never fails: without it links keep the older
 * form. index.html starts the request, so that it does not wait for the scripts. */
export async function loadCanon(ask: () => Promise<Canon>): Promise<void> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(CANON_KEY) ?? 'null')
    if (isCanon(kept)) setCanon(kept)
  } catch {
    // no storage, or not ours
  }
  const fresh = ask().then((c) => {
    if (!isCanon(c)) return
    setCanon(c)
    try {
      localStorage.setItem(CANON_KEY, JSON.stringify(c))
    } catch {
      // ignore
    }
  })
  const settled = fresh.catch(() => {})
  // a first visit waits for it, but not for a server that does not answer
  if (!index) await Promise.race([settled, new Promise((done) => setTimeout(done, WAIT_MS))])
}

function place(x: Index, verseId: number): { book: number; chapter: number; verse: number } | undefined {
  let lo = 0
  let hi = x.chapters.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (x.chapters[mid].first <= verseId) lo = mid
    else hi = mid - 1
  }
  const c = x.chapters[lo]
  if (!c || verseId < c.first || verseId >= c.first + x.canon.books[c.book].verses[c.chapter - 1]) return undefined
  return { book: c.book, chapter: c.chapter, verse: verseId - c.first + 1 }
}

/** A unit's address without a slash before it, if it has one. */
export function addressOf(id: string): string | undefined {
  const x = index
  if (!x) return undefined
  const slug = (book: number) => x.canon.books[book].slug
  if (id.startsWith('p:')) {
    const s = x.slugOf.get(id)
    return s && `parasha/${s}`
  }
  const m = /^(?:c:(\d+):(\d+)|([vs]):(\d+))$/.exec(id)
  if (!m) return undefined
  if (m[1] !== undefined) return (x.starts[Number(m[1])]?.[Number(m[2]) - 1] ?? -1) >= 0 ? `${slug(Number(m[1]))}/${Number(m[2])}` : undefined
  const n = Number(m[4])
  if (m[3] === 'v') {
    const p = place(x, n)
    return p && `${slug(p.book)}/${p.chapter}/${p.verse}`
  }
  const span = x.spans[n - 1]
  const a = span && place(x, span[0])
  const b = span && place(x, span[1])
  return a && b && `${slug(a.book)}/${a.chapter}/${a.verse}-${b.chapter === a.chapter ? '' : `${b.chapter}.`}${b.verse}`
}

const NUM = '[1-9]\\d{0,2}'
const SPAN = new RegExp(`^(${NUM})(?:-(?:(${NUM})\\.)?(${NUM}))?$`)

/** The unit an address (its parts) names. */
export function unitAt(parts: string[]): string | undefined {
  const x = index
  if (!x) return undefined
  if (parts.length === 2 && parts[0] === 'parasha') return x.parashaOf.get(parts[1])
  const book = x.bookOf.get(parts[0])
  if (book === undefined || parts.length < 2 || parts.length > 3 || !new RegExp(`^${NUM}$`).test(parts[1])) return undefined
  const chapter = Number(parts[1])
  const verse = (c: number, v: number) => {
    const first = x.starts[book][c - 1] ?? -1
    return first >= 0 && v <= x.canon.books[book].verses[c - 1] ? first + v - 1 : undefined
  }
  if (verse(chapter, 1) === undefined) return undefined
  if (parts.length === 2) return `c:${book}:${chapter}`
  const m = SPAN.exec(parts[2])
  const first = m && verse(chapter, Number(m[1]))
  if (!m || first === undefined || first === null) return undefined
  if (m[3] === undefined) return `v:${first}`
  const last = verse(Number(m[2] ?? chapter), Number(m[3]))
  const k = x.spanAt.get(`${first}-${last}`)
  return k === undefined ? undefined : `s:${k}`
}

/** How many verses a chapter has; nothing when there is no such chapter (or no answer yet). */
export const versesIn = (book: number, chapter: number): number | undefined => index?.canon.books[book]?.verses[chapter - 1] || undefined

/** How many chapters a book has; nothing before the answer is there. */
export const chaptersIn = (book: number): number | undefined => index?.canon.books[book]?.verses.length

/** The book an address starts with. */
export const bookAt = (slug: string): number | undefined => index?.bookOf.get(slug)

const ID = /^(?:v:\d+|s:\d+|c:\d+:\d+|p:.+)$/

/** A unit in a query parameter (`/compare?a=`): its address with dots, or its id. */
export function refOf(id: string): string {
  const [a, b, ...rest] = addressOf(id)?.split('/') ?? []
  return b === undefined ? id : [a, b, ...rest].join('.')
}

/** The unit a query parameter names, by its address or its id. */
export function unitOfRef(ref: string): string {
  if (ID.test(ref)) return ref
  const [a, b, ...rest] = ref.split('.')
  return unitAt(rest.length ? [a, b, rest.join('.')] : [a, b ?? '']) ?? ref
}

export type View = 'unit' | 'read' | 'neighbourhood'

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return undefined // a malformed escape
  }
}

/** The passage a path shows and in which view, whichever form its address has, or nothing. */
export function passageAt(pathname: string): { view: View; id: string } | undefined {
  const old = /^\/(unit|read|neighbourhood)\/([^/]+)$/.exec(pathname)
  if (old) {
    const id = decoded(old[2])
    return id === undefined ? undefined : { view: old[1] as View, id }
  }
  const parts = pathname.split('/').filter(Boolean)
  const view = parts[0] === 'read' || parts[0] === 'neighbourhood' ? parts[0] : 'unit'
  const id = unitAt(view === 'unit' ? parts : parts.slice(1))
  return id === undefined ? undefined : { view, id }
}

/** The path of a passage in a view. */
export function passagePath(view: View, id: string): string {
  const a = addressOf(id)
  if (a === undefined) return `/${view}/${encodeURIComponent(id)}`
  return view === 'unit' ? `/${a}` : `/${view}/${a}`
}

/** The psalms by form: the one page with a book's name. `/psalms/14` is not under it. */
export const PSALMS_PAGE = '/psalms'

/** Whether an address is a page or under it (`/sequences/1` under `/sequences`). */
export const isUnder = (pathname: string, page: string) => pathname === page || (page !== PSALMS_PAGE && pathname.startsWith(`${page}/`))

/** An address written in the older form, with its parameters, in the readable one. */
export function readableHref(href: string): string {
  const at = href.indexOf('?')
  const [path, search] = at < 0 ? [href, ''] : [href.slice(0, at), href.slice(at)]
  return readable(path, search) ?? href
}

/** Where the older form of an address is now (`/unit/…`, `/compare?a=c:26:14`), or nothing. */
export function readable(pathname: string, search: string): string | undefined {
  const p = passageAt(pathname)
  if (p) {
    const to = passagePath(p.view, p.id)
    return to === pathname ? undefined : to + search
  }
  if (pathname === '/compare') {
    const params = new URLSearchParams(search)
    let changed = false
    for (const k of ['a', 'b']) {
      const v = params.get(k)
      if (v === null || !ID.test(v) || refOf(v) === v) continue
      params.set(k, refOf(v))
      changed = true
    }
    return changed ? `${pathname}?${params}` : undefined
  }
  const book = bookAt(pathname.slice(1))
  return book !== undefined && pathname !== PSALMS_PAGE ? `/browse/${book}${search}` : undefined
}
