// Interface strings of the verses cited together (DESIGN.md §16.94, D168): two verses one
// rabbinic passage cites. English first, Hebrew typed against it.

import { countEn, numEn } from '../fmt'
import { register } from '../en'

export type CcCorpus = 'mishnah' | 'tosefta' | 'bavli' | 'yerushalmi' | 'midrash'

const fp = (p: number) => (p < 0.001 ? '< 0.001' : p < 0.1 ? p.toFixed(3) : p.toFixed(2))

export const ccEn = {
  title: 'Verses cited together',
  lede: 'When one passage of the Mishnah, the Tosefta, a Talmud or a midrash cites two verses, a reader long ago set them side by side: to learn one from the other, to prove one point twice, to answer one with the other. Here are those pairs, with the passages that join them, each linked to Sefaria in Hebrew. The rabbinic texts themselves are not shown.',
  source: 'Citations from Sefaria’s links',
  sourceLicence: 'CC BY 4.0',
  sourceNote: ': which passage cites which verse.',
  noData: 'The verses cited together were not computed in this build (run bsim cocited).',
  described: (citations: number, passages: number, used: number, pairs: number) =>
    `${countEn(citations, 'citation', 'citations')} in ${countEn(passages, 'passage', 'passages')}; ${numEn(used)} of them cite two verses or more, which gives ${countEn(pairs, 'pair', 'pairs')}.`,
  limits: (max: number, long: number, window: number) =>
    `A passage that cites more than ${numEn(max)} verses is a list of proofs and is left out (${numEn(long)} of them). A verse and one within ${numEn(window)} verses of it in the same book are not a pair: that is a passage quoting on.`,
  claimTitle: 'Did the rabbis join what is alike?',
  holds: 'Borne out',
  fails: 'Not borne out',
  claim: (share: number, topK: number, canon: number, p: number, shuffles: number) =>
    `In ${pct1(share)} of the pairs, one verse has the other among the ${numEn(topK)} verses most like it on the combined list. With the verses dealt again over the same citations (each passage keeps its size, each verse its number of citations) it is ${pct1(canon)}: p ${fp(p)} over ${numEn(shuffles)} shuffles.`,
  stricter: (book: number, p: number) => `Dealt again inside each book only, so that every passage still cites the books it cites: ${pct1(book)}, p ${fp(p)}.`,
  rest: (share: number) =>
    `The other ${pct1(1 - share)} are the pairs the lists do not see: joined by a word in common, by a point of law, by an argument. Those cited together more than once are the leads below.`,
  knownTitle: 'Pairs the tradition reads together',
  knownLede: 'Named before the first run; each should be among the pairs.',
  known: (found: number, of: number) => `${numEn(found)} of ${numEn(of)} found.`,
  found: 'found',
  missing: 'not found',
  longOnly: 'only in a passage left out as a list',
  inPassages: (n: number) => countEn(n, 'passage', 'passages'),
  goldTitle: 'As a gold set',
  goldLede: (pairs: number, queries: number, also: number | null) =>
    `The pairs between two books are a gold set that no editor of cross-references chose. On the dev books: ${countEn(pairs, 'pair', 'pairs')} (both ways) for ${countEn(queries, 'verse', 'verses')}${also === null ? '' : `; Sefaria links ${pct1(also)} of them as well`}. The lists are scored on it as on Sefaria’s links. It is only reported: no model is trained on it.`,
  goldCols: { list: 'List', once: 'Cited together once or more', twice: 'Twice or more', sefaria: 'Sefaria’s links' },
  goldPairs: (n: number) => `${numEn(n)} pairs`,
  pairsTitle: 'The pairs',
  corpora: { mishnah: 'Mishnah', tosefta: 'Tosefta', bavli: 'Bavli', yerushalmi: 'Yerushalmi', midrash: 'Midrash' } as Record<CcCorpus, string>,
  corpusLabel: 'Cited in',
  allCorpora: 'Any',
  leastLabel: 'Cited together',
  least: { 1: 'Once or more', 2: 'Twice or more', 3: 'Three times or more' } as Record<number, string>,
  fusedLabel: 'On the combined list',
  fused: { all: 'Either', in: 'Yes', out: 'No' } as Record<'all' | 'in' | 'out', string>,
  knownOnly: 'Named in advance only',
  between: 'Two books only',
  page: (total: number, page: number, pages: number) => `${countEn(total, 'pair', 'pairs')} · page ${numEn(page)} of ${numEn(pages)}`,
  none: 'No pair here.',
  times: (n: number) => countEn(n, 'passage', 'passages'),
  rank: (r: number) => `rank ${numEn(r)} on the combined list`,
  unranked: 'not on the combined list',
  sefaria: 'also linked by Sefaria',
  knownTag: (where: string) => `named in advance (${where})`,
  sourcesLabel: 'Cited together in',
  more: (n: number) => `and ${numEn(n)} more`,
  onSefaria: '(on Sefaria, in a new tab)',
}

function pct1(x: number): string {
  return `${(x * 100).toFixed(1)}%`
}

register('cc', ccEn)
