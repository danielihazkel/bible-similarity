import { Link } from 'react-router'
import type { Breakdown, Close, Mode } from '../api/types'
import { useT } from '../context/localeContext'
import { formatScore, rankFraction } from '../lib/format'
import { HebrewPlain } from './HebrewText'
import '../styles/components/ScoreBreakdown.css'

// Stored lists hold the top 50 per mode (retrieval.k): a rank bar spans that range.
const LIST_K = 50

function RankBar({ kind, rank }: { kind: 'lex' | 'sem' | 'phr'; rank: number | null }) {
  const m = useT()
  return (
    <div className="rankbar">
      <span className="rankbar-label">{m.rank[kind]}</span>
      <span className="rankbar-track" aria-hidden="true">
        <span className={`rankbar-fill ${kind}`} style={{ width: `${rankFraction(rank, LIST_K) * 100}%` }} />
      </span>
      <span className="rankbar-rank">{rank === null ? m.rank.notInTop(LIST_K) : m.rank.place(rank, LIST_K)}</span>
    </div>
  )
}

/** How close a hit is, in a word (D176), and on a click what that rests on: its place in the lists,
 * the wording in common, the rarest words both have, the score itself. A unit type without levels
 * (paragraphs, parashot) has the details alone. */
export function ScoreBreakdown({
  hit,
  mode,
  phrases = false,
}: {
  hit: Breakdown & { close?: Close | null }
  mode: Mode
  phrases?: boolean
}) {
  const m = useT()
  const { close } = hit
  return (
    <details className="breakdown">
      <summary className={`close-tag ${close?.level ?? 'none'}`}>
        {close ? m.close.levels[close.level] : m.close.details}
      </summary>
      <div className="breakdown-body">
        {close && <p>{m.close.hints[close.level]}</p>}
        {mode === 'fused' && (
          <div className="rankbars">
            <RankBar kind="lex" rank={hit.lex_rank} />
            <RankBar kind="sem" rank={hit.sem_rank} />
            {phrases && <RankBar kind="phr" rank={hit.phr_rank} />}
          </div>
        )}
        {close && <p>{m.close.share(Math.round(close.share * 100))}</p>}
        {close && close.words.length > 0 && (
          <p>
            {m.close.words}{' '}
            {close.words.map((w, i) => (
              <span key={w.lemma}>
                {i > 0 && ' · '}
                <Link to={`/lemma/${encodeURIComponent(w.lemma)}`}>
                  <HebrewPlain text={w.he_lemma} />
                </Link>
              </span>
            ))}
          </p>
        )}
        <p className="muted">
          {m.modes.score(m.modes.names[mode])}: <span className="score">{formatScore(hit.score)}</span>. {m.close.caveat}
        </p>
      </div>
    </details>
  )
}
