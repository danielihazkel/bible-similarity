import { Link, Navigate, useLocation } from 'react-router'
import { useBooks, useResolve } from '../api/hooks'
import type { Book } from '../api/types'
import { JumpField } from '../components/JumpBox'
import { ErrorBox, Loading } from '../components/Status'
import { useLocale } from '../context/localeContext'
import { bookAt, chaptersIn, passagePath, versesIn, type View } from '../lib/address'
import { matchBooks } from '../lib/books'
import { unitLink } from '../lib/links'
import { bookName } from '../lib/names'
import { BROWSE } from '../lib/nav'

interface Asked {
  view: View
  parts: string[] // a book, a chapter and perhaps a verse
}

/** What a path asks for when it is read as a reference (`/ps/14/1`, `/read/תהילים/יד`). */
function asked(pathname: string): Asked | undefined {
  let parts: string[]
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent)
  } catch {
    return undefined // a malformed escape
  }
  const view = parts[0] === 'read' || parts[0] === 'neighbourhood' ? parts[0] : 'unit'
  if (view !== 'unit') parts.shift()
  return parts.length === 2 || parts.length === 3 ? { view, parts: parts.map((p) => p.replaceAll('-', ' ')) } : undefined
}

/** An address that is no page of the site. One that names a passage in another way (a short or a
 * Hebrew book name) is sent on, as the server does for a page it is asked for; one past a book's
 * end says how long the book or the chapter is. */
export function NotFoundPage() {
  const { m } = useLocale()
  const { pathname, search } = useLocation()
  const ref = asked(pathname)
  const found = useResolve(ref?.parts.join(' ') ?? '')
  const books = useBooks().data
  if (ref && found.isPending) return <Loading />
  if (ref && found.error) return <ErrorBox error={found.error} />
  const unit = ref && found.data?.unit
  if (unit) return <Navigate replace to={passagePath(ref.view, unit.unit_id) + search} />
  return (
    <div className="page not-found-page">
      <h1>{m.site.notFound}</h1>
      {ref && books && <Nearest parts={ref.parts} books={books} />}
      <p>{m.site.notFoundHint}</p>
      <JumpField inline />
      <p>
        <Link to={BROWSE}>{m.site.backToBooks}</Link>
      </p>
    </div>
  )
}

/** The book asked for has fewer chapters, or the chapter fewer verses: how many, and the last. */
function Nearest({ parts, books }: { parts: string[]; books: Book[] }) {
  const { m, locale } = useLocale()
  const id = bookAt(parts[0].replaceAll(' ', '-')) ?? matchBooks(books, parts[0], 2).find((b) => b.exact)?.book.book_id
  const book = books.find((b) => b.book_id === id)
  const chapter = Number(parts[1])
  if (!book || !Number.isInteger(chapter)) return null
  const name = bookName(book, locale)
  const verses = versesIn(book.book_id, chapter)
  const chapters = chaptersIn(book.book_id) ?? book.n_chapters
  const last = verses === undefined ? { id: `c:${book.book_id}:${chapters}`, label: m.site.chapterOf(name, chapters) } : undefined
  if (last)
    return (
      <p>
        {m.site.bookLength(name, chapters)} <Link to={unitLink(last.id)}>{last.label}</Link>
      </p>
    )
  const at = m.site.chapterOf(name, chapter)
  return (
    <p>
      {m.site.chapterLength(at, verses!)} <Link to={unitLink(`c:${book.book_id}:${chapter}`)}>{at}</Link>
    </p>
  )
}
