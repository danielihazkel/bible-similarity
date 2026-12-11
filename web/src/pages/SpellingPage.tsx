import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { isStageMissing } from '../api/client'
import { useBooks, useSpelling, useSpellingLemma, useSpellingLemmas } from '../api/hooks'
import type { Book, SpellingResponse } from '../api/types'
import { Choice } from '../components/Controls'
import { PagedList } from '../components/Pager'
import { ErrorBox, Loading, NotComputed } from '../components/Status'
import { TableCsv, TableWrap } from '../components/TableCsv'
import { Term } from '../components/Term'
import { useLocale } from '../context/localeContext'
import { bookName } from '../lib/names'
import { parsePage, useQueryParams } from '../lib/urlState'
import '../i18n/pages/spelling'
import '../styles/pages/SpellingPage.css'

const PAGE_SIZE = 25
type Names = Map<number, Book>

/** A word by its commonest defective and full spelling. */
function Word({ spare, fuller, lemma }: { spare: string | null; fuller: string | null; lemma: string }) {
  return (
    <span className="he-label" dir="rtl" lang="he">
      {spare && fuller ? `${spare} / ${fuller}` : (spare ?? fuller ?? lemma)}
    </span>
  )
}

/** Full and defective spelling (DESIGN.md §16.95, D169): the late books fuller for the same
 * forms, the known answers, the parallel verses, the books, and the words written two ways. */
export function SpellingPage() {
  const { m, locale } = useLocale()
  const t = m.spl
  const res = useSpelling()
  const books = useBooks()
  const names: Names = new Map(books.data?.map((b) => [b.book_id, b]) ?? [])
  const name = (id: number) => {
    const b = names.get(id)
    return b ? bookName(b, locale) : String(id)
  }
  const d = res.data
  return (
    <div className="page spelling-page">
      <h1>{t.title}</h1>
      <p className="lede">{t.lede}</p>
      {isStageMissing(res.error) ? (
        <NotComputed>{t.noData}</NotComputed>
      ) : res.isError ? (
        <ErrorBox error={res.error} />
      ) : !d ? (
        <Loading />
      ) : (
        <>
          <p className="muted small">{t.described(d.words, d.forms, d.two_ways, d.occurrences, d.full)}</p>
          <Claim d={d} name={name} />
          <Known d={d} name={name} />
          {d.synoptic && (
            <section aria-labelledby="spl-parallels">
              <h2 id="spl-parallels">{t.parallelsTitle}</h2>
              <p>
                {d.synoptic.tested && <span className={`dv-verdict ${d.synoptic.holds ? 'holds' : 'fails'}`}>{d.synoptic.holds ? t.holds : t.fails}</span>}{' '}
                {t.parallels(d.parallel_pairs ?? 0, d.synoptic.later_fuller, d.synoptic.pairs, d.synoptic.tested ? d.synoptic.p : null)}
              </p>
            </section>
          )}
          <Words />
          <Books d={d} name={name} />
        </>
      )}
    </div>
  )
}

function Claim({ d, name }: { d: SpellingResponse; name: (id: number) => string }) {
  const t = useLocale().m.spl
  const c = d.claim
  return (
    <section aria-labelledby="spl-claim">
      <h2 id="spl-claim">{t.claimTitle}</h2>
      <p>
        <span className={`dv-verdict ${c.holds ? 'holds' : 'fails'}`}>{c.holds ? t.holds : t.fails}</span> {t.claim(c.late_full ?? 0, c.early_full ?? 0, c.difference, c.null_mean, c.p, d.shuffles)}{' '}
        <Term k="shuffle" />
      </p>
      <p className="muted small">{t.groups(d.early.map(name).join(', '), d.late.map(name).join(', '))}</p>
      {d.rest && <p className="small">{t.rest(d.rest.late_full ?? 0, d.rest.early_full ?? 0, d.rest.p)}</p>}
    </section>
  )
}

function Known({ d, name }: { d: SpellingResponse; name: (id: number) => string }) {
  const t = useLocale().m.spl
  return (
    <section aria-labelledby="spl-known">
      <h2 id="spl-known">{t.knownTitle}</h2>
      <p className="muted small">{t.knownLede}</p>
      <p>
        <span className={`dv-verdict ${d.known_holds ? 'holds' : 'fails'}`}>{d.known_holds ? t.holds : t.fails}</span> {t.known(d.known.filter((k) => k.holds).length, d.known.length)}
      </p>
      <ul className="spl-known">
        {d.known.map((k, i) => (
          <li key={i}>
            <Link to={`/spelling?lemma=${encodeURIComponent(k.lemma)}`}>
              <Word spare={k.spare} fuller={k.fuller} lemma={k.lemma} />
            </Link>{' '}
            <span className="small">
              {k.side ? t.knownSide(k.book_ids.map(name).join(', '), k.full, k.n, k.side) : t.knownCount(k.full, k.expected ?? 0)}: {k.holds ? t.asExpected : t.notExpected}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Books({ d, name }: { d: SpellingResponse; name: (id: number) => string }) {
  const t = useLocale().m.spl
  const early = new Set(d.early)
  const late = new Set(d.late)
  return (
    <section aria-labelledby="spl-books">
      <h2 id="spl-books">{t.booksTitle}</h2>
      <TableCsv name="spelling-books" aria-labelledby="spl-books">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t.bookCols.book}</th>
              <th scope="col" className="num">
                {t.bookCols.n}
              </th>
              <th scope="col" className="num">
                {t.bookCols.full}
              </th>
            </tr>
          </thead>
          <tbody>
            {d.books.map((b) => (
              <tr key={b.book_id}>
                <th scope="row">
                  {name(b.book_id)}
                  {(early.has(b.book_id) || late.has(b.book_id)) && <span className="muted small"> · {early.has(b.book_id) ? t.early : t.late}</span>}
                </th>
                <td className="num">{b.n.toLocaleString('en-US')}</td>
                <td className="num">{b.n ? `${((b.full / b.n) * 100).toFixed(1)}%` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCsv>
    </section>
  )
}

function Words() {
  const { m } = useLocale()
  const t = m.spl
  const [params, update] = useQueryParams()
  const order = params.get('order') === 'gap' ? 'gap' : 'n'
  const q = params.get('q') ?? undefined
  const lemma = params.get('lemma') ?? undefined
  const page = parsePage(params.get('page'))
  const [draft, setDraft] = useState(q ?? '')
  const meta = useSpelling().data
  const res = useSpellingLemmas({ order, q, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    update({ q: draft.trim() || null, page: null })
  }
  return (
    <section aria-labelledby="spl-words">
      <h2 id="spl-words">{t.wordsTitle}</h2>
      {lemma && <Detail lemma={lemma} onClose={() => update({ lemma: null })} />}
      <div className="toolbar">
        <Choice<string> label={t.orderLabel} value={order} options={(['n', 'gap'] as const).map((o) => ({ value: o as string, label: t.orders[o] }))} onChange={(v) => update({ order: v === 'n' ? null : v, page: null })} />
        <form className="spl-search" onSubmit={submit} role="search">
          <label htmlFor="spl-q">{t.search}</label>
          <input id="spl-q" type="search" dir="rtl" lang="he" value={draft} placeholder={t.searchPlaceholder} onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" className="primary">
            {t.find}
          </button>
        </form>
      </div>
      {order === 'gap' && meta && <p className="muted small">{t.gapNote(meta.gap_min)}</p>}
      <PagedList csv="spelling-lemmas" res={res} empty={t.none} summary={(x, p, pages) => t.page(x.total, p, pages)}>
        {(x, stale) => (
          <TableWrap className={stale} aria-labelledby="spl-words">
            <table className="data-table spl-words">
              <thead>
                <tr>
                  <th scope="col">{t.cols.word}</th>
                  <th scope="col" className="num">
                    {t.cols.forms}
                  </th>
                  <th scope="col" className="num">
                    {t.cols.full}
                  </th>
                  <th scope="col" className="num">
                    {t.cols.early}
                  </th>
                  <th scope="col" className="num">
                    {t.cols.late}
                  </th>
                </tr>
              </thead>
              <tbody>
                {x.items.map((w) => (
                  <tr key={w.lemma} className={w.lemma === lemma ? 'spl-open' : undefined}>
                    <th scope="row">
                      <button type="button" className="linkish" aria-label={t.open(w.spare && w.fuller ? `${w.spare} / ${w.fuller}` : w.lemma)} onClick={() => update({ lemma: w.lemma })}>
                        <Word spare={w.spare} fuller={w.fuller} lemma={w.lemma} />
                      </button>
                    </th>
                    <td className="num">{w.forms}</td>
                    <td className="num">{t.share(w.full, w.n)}</td>
                    <td className="num">{t.share(w.early_full, w.early_n)}</td>
                    <td className="num">{t.share(w.late_full, w.late_n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </PagedList>
    </section>
  )
}

/** One word: its spellings form by form, and the books each stands in. */
function Detail({ lemma, onClose }: { lemma: string; onClose: () => void }) {
  const { m, locale } = useLocale()
  const t = m.spl
  const res = useSpellingLemma(lemma)
  const books = useBooks()
  const names: Names = new Map(books.data?.map((b) => [b.book_id, b]) ?? [])
  const d = res.data
  if (res.isError) return <ErrorBox error={res.error} />
  if (!d) return <Loading />
  return (
    <div className="spl-detail" role="region" aria-labelledby="spl-detail">
      <h3 id="spl-detail">
        <Word spare={d.spare} fuller={d.fuller} lemma={d.lemma} /> <span className="type-tag">{m.lemmas.strongsTag(d.lemma)}</span>
      </h3>
      <p className="small">
        <Link to={`/lemma/${encodeURIComponent(d.lemma)}`}>{t.concordance}</Link> ·{' '}
        <button type="button" className="linkish" onClick={onClose}>
          {t.close}
        </button>
      </p>
      {d.n === 0 ? (
        <p className="muted">{t.oneWay}</p>
      ) : (
        <div className="spl-tables">
          <TableWrap aria-label={t.detailTitle}>
            <table className="data-table">
              <caption>{t.detailTitle}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.formCols.form}</th>
                  <th scope="col">{t.formCols.kind}</th>
                  <th scope="col">{t.formCols.morph}</th>
                  <th scope="col" className="num">
                    {t.formCols.n}
                  </th>
                  <th scope="col" className="num">
                    {t.formCols.early}
                  </th>
                  <th scope="col" className="num">
                    {t.formCols.late}
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.forms.map((f) => (
                  <tr key={`${f.form_id}-${f.form}`}>
                    <th scope="row">
                      <span className="he-label" dir="rtl" lang="he">
                        {f.form}
                      </span>
                    </th>
                    <td>{f.full ? t.kinds.full : t.kinds.spare}</td>
                    <td>
                      <bdi className="muted small">{f.morph}</bdi>
                    </td>
                    <td className="num">{f.n.toLocaleString('en-US')}</td>
                    <td className="num">{f.early.toLocaleString('en-US')}</td>
                    <td className="num">{f.late.toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <TableWrap aria-label={t.whereTitle}>
            <table className="data-table">
              <caption>{t.whereTitle}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.bookCols.book}</th>
                  <th scope="col" className="num">
                    {t.formCols.n}
                  </th>
                  <th scope="col" className="num">
                    {t.bookCols.full}
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.books.map((b) => {
                  const book = names.get(b.book_id)
                  return (
                    <tr key={b.book_id}>
                      <th scope="row">{book ? bookName(book, locale) : b.book_id}</th>
                      <td className="num">{b.n.toLocaleString('en-US')}</td>
                      <td className="num">{b.full.toLocaleString('en-US')}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        </div>
      )}
    </div>
  )
}
