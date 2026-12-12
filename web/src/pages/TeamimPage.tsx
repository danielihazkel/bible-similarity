import { Link } from 'react-router'
import { isStageMissing } from '../api/client'
import { useBooks, useTeamim, useTeamimAccent, useTeamimWords } from '../api/hooks'
import type { Book, TeamimAccent, TeamimResponse, TeamimSystem } from '../api/types'
import { Choice } from '../components/Controls'
import { PagedList } from '../components/Pager'
import { ErrorBox, Loading, NotComputed } from '../components/Status'
import { TableCsv, TableWrap } from '../components/TableCsv'
import { Term } from '../components/Term'
import { useLocale } from '../context/localeContext'
import { unitLink } from '../lib/links'
import { bookName } from '../lib/names'
import { parsePage, useQueryParams } from '../lib/urlState'
import '../i18n/pages/teamim'
import '../styles/pages/TeamimPage.css'

const PAGE_SIZE = 25
const SYSTEMS: TeamimSystem[] = ['prose', 'poetic']
const idOf = (a: { system: string; accent: string }) => `${a.system}:${a.accent}`
const parseId = (v: string | null): [TeamimSystem, string] | undefined => {
  const [system, accent] = (v ?? '').split(':')
  return (system === 'prose' || system === 'poetic') && accent ? [system, accent] : undefined
}

/** The accents (te'amim, DESIGN.md §16.96, D170): chanted alike and built alike, the tradition's
 * counts, the rare accents word by word, every accent's counts, the commonest whole-verse chants. */
export function TeamimPage() {
  const { m } = useLocale()
  const t = m.tm
  const res = useTeamim()
  const d = res.data
  return (
    <div className="page teamim-page">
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
          <p className="muted small">
            {t.described(d.verses, d.poetic, d.total, d.sequences)} {d.double > 0 && t.double(d.double)}
          </p>
          <Claim d={d} />
          <Known d={d} />
          <Rare d={d} />
          <Accents d={d} />
          <Common d={d} />
          <Shared d={d} />
        </>
      )}
    </div>
  )
}

function Claim({ d }: { d: TeamimResponse }) {
  const { m, locale } = useLocale()
  const t = m.tm
  const c = d.claim
  const first = d.common[0]
  return (
    <section aria-labelledby="tm-claim">
      <h2 id="tm-claim">{t.claimTitle}</h2>
      {c ? (
        <p>
          <span className={`dv-verdict ${c.holds ? 'holds' : 'fails'}`}>{c.holds ? t.holds : t.fails}</span> {t.claim(c.shared, c.null_mean, c.p, c.top, c.syntax_top, c.pairs, c.min_accents)}{' '}
          <Term k="shuffle" />
        </p>
      ) : (
        <p className="muted">{t.noClaim}</p>
      )}
      <p className="small">
        {t.modeNote}
        {first && (
          <>
            {' '}
            {t.example}: <Link to={unitLink(`v:${first.verse_id}`, '?mode=teamim')}>{t.byChant(locale === 'he' ? first.label_he : first.label_en)}</Link>.
          </>
        )}
      </p>
      {d.scores.length > 0 && (
        <>
          <h3 id="tm-scores">{t.scoresTitle}</h3>
          <p className="small">{t.scoresNote}</p>
          <TableWrap aria-labelledby="tm-scores">
            <table className="data-table tm-scores">
              <thead>
                <tr>
                  <th scope="col">{t.scoreCols.system}</th>
                  <th scope="col" className="num">
                    {t.scoreCols.ndcg}
                  </th>
                  <th scope="col" className="num">
                    {t.scoreCols.mrr}
                  </th>
                  <th scope="col" className="num">
                    {t.scoreCols.recall}
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.scores.map((s) => (
                  <tr key={s.system}>
                    <th scope="row">{t.lists[s.system] ?? s.system}</th>
                    <td className="num">{s.ndcg.toFixed(3)}</td>
                    <td className="num">{s.mrr.toFixed(3)}</td>
                    <td className="num">{s.recall50.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="muted small">{t.queries(d.scores[0].queries)}</p>
        </>
      )}
    </section>
  )
}

function Known({ d }: { d: TeamimResponse }) {
  const t = useLocale().m.tm
  const names = (keys: string[]) => keys.map((k) => t.names[k] ?? k).join(' + ')
  return (
    <section aria-labelledby="tm-known">
      <h2 id="tm-known">{t.knownTitle}</h2>
      <p className="muted small">{t.knownLede}</p>
      <p>
        <span className={`dv-verdict ${d.known_holds ? 'holds' : 'fails'}`}>{d.known_holds ? t.holds : t.fails}</span> {t.known(d.known.filter((k) => k.holds).length, d.known.length)}
      </p>
      <ul className="tm-known">
        {d.known.map((k, i) => (
          <li key={i}>
            {t.knownRow(names(k.accents), k.system, k.n, k.expected)}
            {k.listed !== null && t.knownListed(k.listed)}: {k.holds ? t.asExpected : t.notExpected}
            {k.missing.length > 0 && <span className="small"> {t.knownMissing(k.missing.join(', '))}</span>}
            {k.extra.length > 0 && <span className="small"> {t.knownExtra(k.extra.join(', '))}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Rare({ d }: { d: TeamimResponse }) {
  const { m, locale } = useLocale()
  const t = m.tm
  const [params, update] = useQueryParams()
  const rare = d.accents.filter((a) => a.rare)
  const picked = parseId(params.get('rare'))
  const page = parsePage(params.get('page'))
  const res = useTeamimWords({ system: picked?.[0], accent: picked?.[1], limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
  const label = (a: TeamimAccent) => `${t.names[a.accent] ?? a.accent} · ${t.systems[a.system]}`
  const options = [{ value: '', label: t.all }, ...rare.map((a) => ({ value: idOf(a), label: label(a) }))]
  return (
    <section aria-labelledby="tm-rare">
      <h2 id="tm-rare">{t.rareTitle}</h2>
      <p className="muted small">
        {t.rareLede(
          d.rare_max,
          rare.length,
          rare.reduce((n, a) => n + a.n, 0),
        )}
      </p>
      <div className="toolbar">
        <Choice<string> label={t.accentLabel} value={picked ? picked.join(':') : ''} options={options} onChange={(v) => update({ rare: v || null, page: null })} />
      </div>
      <PagedList csv="teamim-words" res={res} empty={t.none} summary={(x, p, pages) => t.wordsPage(x.total, p, pages)}>
        {(x, stale) => (
          <TableWrap className={stale} aria-labelledby="tm-rare">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{t.wordCols.word}</th>
                  <th scope="col">{t.wordCols.verse}</th>
                  <th scope="col">{t.wordCols.accent}</th>
                  <th scope="col">{t.wordCols.system}</th>
                </tr>
              </thead>
              <tbody>
                {x.items.map((w) => (
                  <tr key={`${w.system}-${w.accent}-${w.verse_id}-${w.display_idx}`}>
                    <th scope="row">
                      <span className="he tm-word" dir="rtl" lang="he">
                        {w.word}
                      </span>
                    </th>
                    <td>
                      <Link to={unitLink(`v:${w.verse_id}`)}>{locale === 'he' ? w.label_he : w.label_en}</Link>
                    </td>
                    <td>{t.names[w.accent] ?? w.accent}</td>
                    <td>{t.systems[w.system]}</td>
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

function Accents({ d }: { d: TeamimResponse }) {
  const { m } = useLocale()
  const t = m.tm
  const [params, update] = useQueryParams()
  const open = parseId(params.get('accent'))
  return (
    <section aria-labelledby="tm-accents">
      <h2 id="tm-accents">{t.accentsTitle}</h2>
      <p className="muted small">{t.accentsLede}</p>
      {open && <Detail system={open[0]} accent={open[1]} onClose={() => update({ accent: null })} />}
      <TableCsv name="teamim-accents" aria-labelledby="tm-accents">
        <table className="data-table tm-accents">
          <thead>
            <tr>
              <th scope="col">{t.accentCols.accent}</th>
              <th scope="col">{t.accentCols.system}</th>
              <th scope="col">{t.accentCols.kind}</th>
              <th scope="col" className="num">
                {t.accentCols.n}
              </th>
              <th scope="col" className="num">
                {t.accentCols.verses}
              </th>
              <th scope="col" className="num">
                {t.accentCols.books}
              </th>
            </tr>
          </thead>
          <tbody>
            {d.accents.map((a) => {
              const name = t.names[a.accent] ?? a.accent
              return (
                <tr key={idOf(a)} className={open && idOf(a) === open.join(':') ? 'tm-open' : undefined}>
                  <th scope="row">
                    <button type="button" className="linkish" aria-label={t.open(`${name} · ${t.systems[a.system]}`)} onClick={() => update({ accent: idOf(a) })}>
                      {name}
                    </button>
                    {a.rare && <span className="type-tag tm-rare-tag">{t.rare}</span>}
                  </th>
                  <td>{t.systems[a.system]}</td>
                  <td>{t.kinds[a.kind]}</td>
                  <td className="num">{a.n.toLocaleString('en-US')}</td>
                  <td className="num">{a.verses.toLocaleString('en-US')}</td>
                  <td className="num">{a.books}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableCsv>
    </section>
  )
}

/** One accent book by book. */
function Detail({ system, accent, onClose }: { system: TeamimSystem; accent: string; onClose: () => void }) {
  const { m, locale } = useLocale()
  const t = m.tm
  const res = useTeamimAccent(system, accent)
  const books = useBooks()
  const names = new Map<number, Book>(books.data?.map((b) => [b.book_id, b]) ?? [])
  const [, update] = useQueryParams()
  const d = res.data
  if (res.isError) return <ErrorBox error={res.error} />
  if (!d) return <Loading />
  const title = t.detailTitle(t.names[d.accent] ?? d.accent, t.systems[d.system])
  return (
    <div className="tm-detail" role="region" aria-labelledby="tm-detail">
      <h3 id="tm-detail">{title}</h3>
      <p className="small">
        {d.rare && (
          <>
            <button type="button" className="linkish" onClick={() => update({ rare: idOf(d), page: null, accent: null })}>
              {t.itsWords}
            </button>{' '}
            ·{' '}
          </>
        )}
        <button type="button" className="linkish" onClick={onClose}>
          {t.close}
        </button>
      </p>
      <TableWrap aria-labelledby="tm-detail">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t.bookCols.book}</th>
              <th scope="col" className="num">
                {t.bookCols.n}
              </th>
            </tr>
          </thead>
          <tbody>
            {d.by_book.map((b) => {
              const book = names.get(b.book_id)
              return (
                <tr key={b.book_id}>
                  <th scope="row">{book ? bookName(book, locale) : b.book_id}</th>
                  <td className="num">{b.n.toLocaleString('en-US')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}

function Common({ d }: { d: TeamimResponse }) {
  const { m, locale } = useLocale()
  const t = m.tm
  return (
    <section aria-labelledby="tm-common">
      <h2 id="tm-common">{t.commonTitle}</h2>
      <p className="muted small">{t.commonLede}</p>
      {SYSTEMS.filter((s) => d.common.some((c) => c.system === s)).map((s) => (
        <TableCsv key={s} name={`teamim-sequences-${s}`} aria-label={`${t.commonTitle}: ${t.systems[s]}`}>
          <table className="data-table tm-common">
            <caption>{t.systems[s]}</caption>
            <thead>
              <tr>
                <th scope="col">{t.commonCols.seq}</th>
                <th scope="col" className="num">
                  {t.commonCols.n}
                </th>
                <th scope="col">{t.commonCols.first}</th>
              </tr>
            </thead>
            <tbody>
              {d.common
                .filter((c) => c.system === s)
                .map((c) => {
                  const label = locale === 'he' ? c.label_he : c.label_en
                  return (
                    <tr key={c.seq.join(' ')}>
                      <th scope="row">{c.seq.map((a) => t.names[a] ?? a).join(' · ')}</th>
                      <td className="num">{c.n.toLocaleString('en-US')}</td>
                      <td>
                        <Link to={unitLink(`v:${c.verse_id}`, '?mode=teamim')} title={t.byChant(label)}>
                          {label}
                        </Link>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </TableCsv>
      ))}
    </section>
  )
}

function Shared({ d }: { d: TeamimResponse }) {
  const t = useLocale().m.tm
  if (d.shared.length === 0) return null
  return (
    <section aria-labelledby="tm-shared">
      <h2 id="tm-shared">{t.sharedTitle}</h2>
      <p className="muted small">{t.sharedLede}</p>
      <ul className="tm-shared">
        {d.shared.map((s) => (
          <li key={`${s.system}-${s.sign}`}>
            <span className="he tm-sign" dir="rtl" lang="he" aria-hidden="true">
              {`א${s.sign}`}
            </span>{' '}
            {s.accents.map((a) => t.names[a] ?? a).join(' / ')} <span className="muted small">· {t.systems[s.system]} · {s.told_apart ? t.sharedApart : t.sharedNot}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
