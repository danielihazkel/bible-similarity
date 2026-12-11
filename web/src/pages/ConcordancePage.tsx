import { Link, useParams } from 'react-router'
import { useBooks, useLemma, useSpellingLemma } from '../api/hooks'
import { ExportCsv } from '../components/ExportCsv'
import { HebrewText } from '../components/HebrewText'
import { PagedList } from '../components/Pager'
import { SensesPanel } from '../components/SensesPanel'
import { PageWait } from '../components/Status'
import { UnitName } from '../components/UnitName'
import { useLocale } from '../context/localeContext'
import { bookName } from '../lib/names'
import type { Highlight } from '../lib/highlight'
import { unitLink } from '../lib/links'
import { parsePage, useQueryParams } from '../lib/urlState'
import '../i18n/pages/vocabulary'
import '../i18n/pages/spelling'

const PAGE_SIZE = 50

/** Every verse containing one content lemma, with its distribution over the books. */
export function ConcordancePage() {
  const { m, locale } = useLocale()
  const lemma = useParams().lemma!
  const [params, update] = useQueryParams()
  const bookParam = params.get('book')
  const book = bookParam === null || bookParam === '' ? undefined : Number(bookParam)
  const page = parsePage(params.get('page'))
  const books = useBooks()
  const conc = useLemma(lemma, book, PAGE_SIZE, (page - 1) * PAGE_SIZE)
  if (conc.isPending || conc.error) return <PageWait className="page concordance-page" error={conc.error} />

  const c = conc.data
  const names = new Map(books.data?.map((b) => [b.book_id, b]) ?? [])
  const most = Math.max(...c.by_book.map((b) => b.n_verses))
  return (
    <div className="page concordance-page">
      <h1>
        <span className="he-label big" dir="rtl" lang="he">
          {c.he_lemma}
        </span>{' '}
        <span className="type-tag">{m.lemmas.strongsTag(c.lemma)}</span>
      </h1>
      <p className="lede">
        {m.concordance.occurrences(c.n_words, c.n_verses, c.by_book.length)}
      </p>
      {c.first && (
        <p className="muted small conc-first">
          <Link to={unitLink(`v:${c.first.first_verse.verse_id}`)}>{m.vc.first(locale === 'he' ? c.first.first_verse.ref_he : c.first.first_verse.ref)}</Link>
          {c.first.section && ` · ${m.vc.firstSection[c.first.section]}`}
          {c.first.hapax && ` · ${m.vc.hapaxNote}`}
        </p>
      )}

      <SpellingLine lemma={c.lemma} />

      <section aria-label={m.concordance.byBook}>
        <h2>{m.concordance.byBook}</h2>
        <ul className="book-bars">
          {c.by_book.map((b) => {
            const on = book === b.book_id
            return (
              <li key={b.book_id}>
                <button
                  type="button"
                  className={on ? 'on' : undefined}
                  aria-pressed={on}
                  onClick={() => update({ book: on ? null : String(b.book_id), page: null })}
                  title={on ? m.concordance.allBooks : m.concordance.onlyBook}
                >
                  <span className="bar-label">{names.has(b.book_id) ? bookName(names.get(b.book_id)!, locale) : b.book_id}</span>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${(b.n_verses / most) * 100}%` }} />
                  </span>
                  <span className="bar-n">{b.n_verses}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <SensesPanel lemma={lemma} />

      <h2>
        {book !== undefined && names.get(book)
          ? m.concordance.versesIn(bookName(names.get(book)!, locale))
          : m.concordance.verses}{' '}
        <span className="muted small">({m.num(c.total)})</span>
      </h2>
      <PagedList
        res={conc}
        empty={m.concordance.none}
        summary={(d) => (
          <ExportCsv
            filename={`concordance-${lemma}-p${page}.csv`}
            rows={() => d.items.map((h) => ({ verse: h.label_en, reference: h.label_he, text: h.verse.text_display }))}
            all={{ list: 'concordance', params: { lemma, book } }}
          />
        )}
      >
        {(d, stale) => (
          <ol className={`hits ${stale}`}>
            {d.items.map((h) => (
              <li key={h.verse.verse_id} className="hit">
                <div className="hit-head">
                  <Link className="hit-ref" to={unitLink(`v:${h.verse.verse_id}`)}>
                    <UnitName en={h.label_en} he={h.label_he} />
                  </Link>
                </div>
                <p className="hit-text">
                  <HebrewText verse={h.verse} highlight={new Map(h.display_idxs.map((i) => [i, 'shared'])) as Highlight} />
                </p>
              </li>
            ))}
          </ol>
        )}
      </PagedList>
    </div>
  )
}

/** A word written two ways (§16.95): its spellings with their counts, and the way to its books. */
function SpellingLine({ lemma }: { lemma: string }) {
  const t = useLocale().m.spl
  const d = useSpellingLemma(lemma).data
  if (!d || d.n === 0) return null
  const counts = new Map<string, number>()
  for (const f of d.forms) counts.set(f.form, (counts.get(f.form) ?? 0) + f.n)
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4)
  return (
    <p className="muted small conc-spelling">
      {t.twoWays}{' '}
      {top.map(([form, n], i) => (
        <span key={form}>
          {i > 0 && ' · '}
          <span className="he-label" dir="rtl" lang="he">
            {form}
          </span>{' '}
          {n.toLocaleString('en-US')}
        </span>
      ))}{' '}
      · <Link to={`/spelling?lemma=${encodeURIComponent(lemma)}`}>{t.where}</Link>
    </p>
  )
}
