import { Link } from 'react-router'
import { isStageMissing } from '../api/client'
import { useCocited, useCocitedPairs } from '../api/hooks'
import type { CocitedCorpus, CocitedPair, CocitedResponse } from '../api/types'
import { Choice, KnownOnly } from '../components/Controls'
import { HebrewText } from '../components/HebrewText'
import { PagedList } from '../components/Pager'
import { ErrorBox, Loading, NotComputed } from '../components/Status'
import { TableWrap } from '../components/TableCsv'
import { StatTh, Term } from '../components/Term'
import { UnitFilter } from '../components/UnitFilter'
import { useLocale } from '../context/localeContext'
import { compareLink, unitLink } from '../lib/links'
import { parsePage, useQueryParams } from '../lib/urlState'
import '../i18n/pages/cocited'
import '../styles/pages/CocitedPage.css'

const PAGE_SIZE = 20
const CORPORA: CocitedCorpus[] = ['mishnah', 'tosefta', 'bavli', 'yerushalmi', 'midrash']
const MODES = ['lexical', 'semantic', 'fused'] as const
const LEAST = [1, 2, 3]
const isCorpus = (x: string | null): x is CocitedCorpus => CORPORA.includes(x as CocitedCorpus)

/** Verses one rabbinic passage cites together (DESIGN.md §16.94, D168): the claim against the
 * fused lists, the pairs named in advance, the pairs as a gold, and the pairs with their sources. */
export function CocitedPage() {
  const { m } = useLocale()
  const t = m.cc
  const res = useCocited()
  const d = res.data
  return (
    <div className="page cocited-page">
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
            {t.described(d.citations, d.passages, d.passages_used, d.pairs)} {t.limits(d.max_verses, d.passages_long, d.window)}
          </p>
          <p className="muted small">
            {t.source} (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              {t.sourceLicence}
            </a>
            ){t.sourceNote}
          </p>
          <Claim d={d} />
          <Known d={d} />
          <Gold d={d} />
          <Pairs />
        </>
      )}
    </div>
  )
}

function Claim({ d }: { d: CocitedResponse }) {
  const t = useLocale().m.cc
  return (
    <section aria-labelledby="cc-claim">
      <h2 id="cc-claim">{t.claimTitle}</h2>
      <p>
        <span className={`dv-verdict ${d.holds ? 'holds' : 'fails'}`}>{d.holds ? t.holds : t.fails}</span> {t.claim(d.share, d.top_k, d.null.canon, d.p.canon, d.shuffles)}{' '}
        <Term k="shuffle" />
      </p>
      <p className="small">{t.stricter(d.null.book, d.p.book)}</p>
      <p className="muted small">{t.rest(d.share)}</p>
    </section>
  )
}

function Known({ d }: { d: CocitedResponse }) {
  const { m, locale } = useLocale()
  const t = m.cc
  const he = locale === 'he'
  return (
    <section aria-labelledby="cc-known">
      <h2 id="cc-known">{t.knownTitle}</h2>
      <p className="muted small">{t.knownLede}</p>
      <p>
        <span className={`dv-verdict ${d.known_holds ? 'holds' : 'fails'}`}>{d.known_holds ? t.holds : t.fails}</span> {t.known(d.known_found, d.known.length)}
      </p>
      <ul className="cc-known">
        {d.known.map((k) => (
          <li key={`${k.a_vid}-${k.b_vid}`}>
            <Link to={compareLink(`v:${k.a_vid}`, `v:${k.b_vid}`)}>
              {he ? k.a_ref_he : k.a_ref} ↔ {he ? k.b_ref_he : k.b_ref}
            </Link>{' '}
            <bdi className="muted small">{he ? k.where_he : k.where}</bdi>{' '}
            <span className="small">{k.found ? `${t.found} · ${t.inPassages(k.passages)}` : k.long_only ? `${t.missing}: ${t.longOnly}` : t.missing}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Gold({ d }: { d: CocitedResponse }) {
  const { m } = useLocale()
  const t = m.cc
  const g = d.gold
  if (!g) return null
  const once = g.at['1']
  const twice = g.at['2']
  if (!once) return null
  const cell = (x: Record<string, number> | undefined) => (x?.['ndcg@10'] === undefined ? '–' : x['ndcg@10'].toFixed(3))
  return (
    <section aria-labelledby="cc-gold">
      <h2 id="cc-gold">{t.goldTitle}</h2>
      <p className="muted small">{t.goldLede(once.pairs, once.queries, once.also_sefaria)}</p>
      <TableWrap aria-labelledby="cc-gold">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t.goldCols.list}</th>
              <StatTh k="ndcg" className="num">
                {t.goldCols.once} · nDCG@10
              </StatTh>
              {twice && (
                <StatTh k="ndcg" className="num">
                  {t.goldCols.twice} · nDCG@10
                </StatTh>
              )}
              <StatTh k="ndcg" className="num">
                {t.goldCols.sefaria} · nDCG@10
              </StatTh>
            </tr>
          </thead>
          <tbody>
            {MODES.map((mode) => (
              <tr key={mode}>
                <th scope="row">{m.modes.names[mode]}</th>
                <td className="num">{cell(once.results[mode])}</td>
                {twice && <td className="num">{cell(twice.results[mode])}</td>}
                <td className="num">{cell(g.sefaria[mode])}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="muted small" />
              <td className="num muted small">{t.goldPairs(once.pairs)}</td>
              {twice && <td className="num muted small">{t.goldPairs(twice.pairs)}</td>}
              <td className="num muted small">{t.goldPairs(g.sefaria_pairs)}</td>
            </tr>
          </tfoot>
        </table>
      </TableWrap>
    </section>
  )
}

function Pairs() {
  const { m } = useLocale()
  const t = m.cc
  const [params, update] = useQueryParams()
  const cp = params.get('corpus')
  const corpus = isCorpus(cp) ? cp : undefined
  const fp = params.get('fused')
  const fused = fp === 'in' || fp === 'out' ? fp : undefined
  const least = LEAST.includes(Number(params.get('least'))) ? Number(params.get('least')) : 1
  const known = params.get('known') === '1'
  const between = params.get('between') === '1'
  const unit = params.get('unit') ?? undefined
  const page = parsePage(params.get('page'))
  const set = (changes: Record<string, string | null>) => update({ ...changes, page: null })
  const res = useCocitedPairs({ corpus, fused, least, known, between, unit, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
  return (
    <section aria-labelledby="cc-pairs">
      <h2 id="cc-pairs">{t.pairsTitle}</h2>
      {unit && <UnitFilter unitId={unit} onClear={() => set({ unit: null })} />}
      <div className="toolbar">
        <Choice<string>
          label={t.leastLabel}
          value={String(least)}
          options={LEAST.map((n) => ({ value: String(n), label: t.least[n] }))}
          onChange={(v) => set({ least: v === '1' ? null : v })}
        />
        <Choice<string>
          label={t.fusedLabel}
          value={fused ?? 'all'}
          options={(['all', 'in', 'out'] as const).map((f) => ({ value: f as string, label: t.fused[f] }))}
          onChange={(v) => set({ fused: v === 'all' ? null : v })}
        />
        <Choice<string>
          label={t.corpusLabel}
          value={corpus ?? ''}
          options={[{ value: '', label: t.allCorpora }, ...CORPORA.map((c) => ({ value: c as string, label: t.corpora[c] }))]}
          onChange={(v) => set({ corpus: v || null })}
        />
        <KnownOnly checked={known} label={t.knownOnly} onChange={(on) => set({ known: on ? '1' : null })} />
        <KnownOnly checked={between} label={t.between} onChange={(on) => set({ between: on ? '1' : null })} />
      </div>
      <PagedList csv="cocited-pairs" res={res} empty={t.none} summary={(x, p, pages) => t.page(x.total, p, pages)}>
        {(x, stale) => (
          <ol className={`disc-list cc-pairs ${stale}`}>
            {x.items.map((p) => (
              <PairItem key={p.pair_id} p={p} />
            ))}
          </ol>
        )}
      </PagedList>
    </section>
  )
}

/** The sources by label: two paragraphs of one page read as one line, with their number. */
function byLabel(sources: CocitedPair['sources']) {
  const seen = new Map<string, { s: CocitedPair['sources'][number]; n: number }>()
  for (const s of sources) {
    const got = seen.get(s.label)
    if (got) got.n += 1
    else seen.set(s.label, { s, n: 1 })
  }
  return [...seen.values()]
}

function PairItem({ p }: { p: CocitedPair }) {
  const { m, locale } = useLocale()
  const t = m.cc
  const he = locale === 'he'
  const a = `v:${p.a_verse.verse_id}`
  const b = `v:${p.b_verse.verse_id}`
  return (
    <li className="disc cc-pair">
      <div className="hit-head">
        <Link to={unitLink(a)}>{he ? p.a_ref_he : p.a_ref}</Link>
        <span className="muted">↔</span>
        <Link to={unitLink(b)}>{he ? p.b_ref_he : p.b_ref}</Link>
        <span className="phrase-tag">{t.times(p.passages)}</span>
        <span className={`small ${p.fused_rank === null ? 'cc-lead' : 'muted'}`}>{p.fused_rank === null ? t.unranked : t.rank(p.fused_rank)}</span>
        {p.sefaria && <span className="muted small">{t.sefaria}</span>}
        {p.known && (
          <span className="muted small">
            <bdi>{t.knownTag(he && p.known_he ? p.known_he : p.known)}</bdi>
          </span>
        )}
        <span className="hit-actions">
          <Link className="linkish" to={compareLink(a, b)}>
            {m.hit.compare}
          </Link>
        </span>
      </div>
      <div className="cc-sides">
        <p>
          <HebrewText verse={p.a_verse} />
        </p>
        <p>
          <HebrewText verse={p.b_verse} />
        </p>
      </div>
      <p className="small cc-sources">
        <span className="muted">{t.sourcesLabel}</span>{' '}
        {byLabel(p.sources).map(({ s, n }, i) => (
          <span key={s.cite}>
            {i > 0 && ' · '}
            {/* each source on its own: a run of Hebrew names keeps the line's direction */}
            <bdi>
              <a href={s.url} target="_blank" rel="noreferrer" lang="he" dir="rtl" title={`${t.corpora[s.corpus]} ${t.onSefaria}`}>
                {s.label}
              </a>
              {n > 1 && <span className="muted"> ×{n}</span>}
            </bdi>
          </span>
        ))}
        {p.passages > p.sources.length && <span className="muted"> · {t.more(p.passages - p.sources.length)}</span>}
      </p>
    </li>
  )
}
