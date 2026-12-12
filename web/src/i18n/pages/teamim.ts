// Interface strings of the accents (te'amim, DESIGN.md §16.96, D170): the page, the names of the
// accents (the page and the reader's word panel), the mode's score table. English first, Hebrew
// typed against it.

import { countEn, numEn } from '../fmt'
import { register } from '../en'

export const fp = (p: number) => (p < 0.001 ? '< 0.001' : p < 0.1 ? p.toFixed(3) : p.toFixed(2))
export const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`

/** Every accent key of `text/teamim.py`, both systems. */
export type AccentKey =
  | 'silluq' | 'etnahta' | 'segolta' | 'shalshelet' | 'zaqef_qatan' | 'zaqef_gadol' | 'tipeha' | 'revia' | 'zarqa' | 'pashta'
  | 'yetiv' | 'tevir' | 'geresh' | 'gershayim' | 'pazer' | 'qarne_para' | 'telisha_gedola' | 'legarmeh' | 'munah' | 'mahpakh'
  | 'merkha' | 'merkha_kefula' | 'darga' | 'qadma' | 'telisha_qetana' | 'galgal' | 'mayela' | 'oleh_ve_yored' | 'revia_mugrash'
  | 'shalshelet_gedola' | 'shalshelet_qetana' | 'tsinnor' | 'tsinnorit' | 'dehi' | 'mahpakh_legarmeh' | 'azla_legarmeh' | 'azla'
  | 'tarha' | 'illuy' | 'atnah_hafukh' | 'geresh_muqdam' // prettier-ignore

export const tmEn = {
  title: 'The accents (te’amim)',
  lede: 'Every word of the text carries an accent. It sets the word’s chant, and it either joins the word to the next or parts it from it, so the accents of a verse show how it is divided. The 21 prose books share one system; Psalms, Proverbs and the poetry of Job (3:2–42:6) have another. Here each accent is read by name from the pointed text, word by word.',
  noData: 'The accents were not counted in this build (run bsim teamim).',
  described: (verses: number, poetic: number, total: number, sequences: number) =>
    `${numEn(total)} accents in ${numEn(verses)} verses, ${numEn(poetic)} of them in the poetic system. The verses are chanted to ${numEn(sequences)} different sequences of accents.`,
  double: (n: number) =>
    `${countEn(n, 'prose verse has', 'prose verses have')} two etnahtas: Genesis 35:22 and verses of the Ten Commandments, which are written with both of their chants. Both are read here.`,
  claimTitle: 'Are verses chanted alike built alike?',
  holds: 'Borne out',
  fails: 'Not borne out',
  claim: (shared: number, nullMean: number | null, p: number, top: number, syntaxTop: number, pairs: number, min: number) =>
    `The accents follow the sense: they part a verse where its clauses part. So two verses with the same chant should be built the same way. For each verse of at least ${numEn(min)} accents, its first ${numEn(top)} neighbours by chant were looked for among its first ${numEn(syntaxTop)} neighbours by clause shape: ${pct1(shared)} of them are there (${countEn(pairs, 'pair', 'pairs')}). Verses of the same length drawn at random are there ${nullMean === null ? '–' : pct1(nullMean)} of the time (p ${fp(p)}).`,
  noClaim: 'The claim was not tested: this build has no list of neighbours by clause shape.',
  modeNote: 'A verse’s neighbours by chant are on its own page, under the mode “Chant”.',
  example: 'An example',
  scoresTitle: 'Does chant find parallels?',
  scoresNote: 'It is not expected to, and it does not. Scored like every list against the cross-references of the dev books, the chant list stands far below the other lists that look at form alone.',
  scoreCols: { system: 'List', ndcg: 'nDCG@10', mrr: 'MRR@10', recall: 'Recall@50' },
  lists: { bm25_teamim: 'Chant (accents)', bm25_syntax: 'Clauses', bm25_morph: 'Structural' } as Record<string, string>,
  queries: (n: number) => `${countEn(n, 'query verse', 'query verses')} of the dev split.`,
  knownTitle: 'The tradition’s counts',
  knownLede: 'Fixed before the first run: the counts made on the Leningrad Codex. The text read here is another edition (Miqra according to the Masorah), so a count that differs is shown as it is.',
  known: (found: number, of: number) => `${numEn(found)} of ${numEn(of)} as counted.`,
  knownRow: (names: string, system: 'prose' | 'poetic', n: number, expected: number) =>
    `${names} in ${system === 'prose' ? 'the 21 prose books' : 'Psalms, Proverbs and Job'}: ${numEn(n)} here, ${numEn(expected)} counted`,
  knownListed: (listed: number) => `, in the ${countEn(listed, 'verse', 'verses')} the list names`,
  knownMissing: (refs: string) => `Listed, not found here: ${refs}.`,
  knownExtra: (refs: string) => `Found here, not listed: ${refs}.`,
  asExpected: 'as counted',
  notExpected: 'not as counted',
  systems: { prose: 'Prose books', poetic: 'Poetic books' } as Record<'prose' | 'poetic', string>,
  kinds: { disjunctive: 'Pause', conjunctive: 'Joining' } as Record<'disjunctive' | 'conjunctive', string>,
  rareTitle: 'The rare accents, word by word',
  rareLede: (max: number, accents: number, words: number) =>
    `An accent written at most ${numEn(max)} times in its system: ${countEn(accents, 'accent', 'accents')}, ${countEn(words, 'word', 'words')}.`,
  accentLabel: 'Accent',
  all: 'All',
  wordCols: { word: 'Word', verse: 'Verse', accent: 'Accent', system: 'System' },
  wordsPage: (total: number, page: number, pages: number) => `${countEn(total, 'word', 'words')} · page ${numEn(page)} of ${numEn(pages)}`,
  none: 'No word here.',
  accentsTitle: 'Every accent',
  accentsLede: 'A pause parts its word from the next; a joining accent leads on to it.',
  accentCols: { accent: 'Accent', system: 'System', kind: 'Kind', n: 'Times', verses: 'Verses', books: 'Books' },
  rare: 'rare',
  open: (name: string) => `${name} book by book`,
  detailTitle: (name: string, system: string) => `${name} (${system}) book by book`,
  bookCols: { book: 'Book', n: 'Times' },
  close: 'Close',
  itsWords: 'its words',
  commonTitle: 'The commonest chants of a whole verse',
  commonLede: 'Verses with the same accents from the first word to the last.',
  commonCols: { seq: 'Accents in order', system: 'System', n: 'Verses', first: 'The first of them' },
  byChant: (label: string) => `The neighbours of ${label} by chant`,
  sharedTitle: 'One sign, two accents',
  sharedLede: 'Some signs are read as one accent or another by where they stand.',
  sharedApart: 'told apart by where the sign stands',
  sharedNot: 'a munah before a paseq is always counted as a legarmeh here, though not every one is',
  // the reader's word panel
  wordAccents: 'Accents',
  names: {
    silluq: 'Silluq',
    etnahta: 'Etnahta',
    segolta: 'Segolta',
    shalshelet: 'Shalshelet',
    zaqef_qatan: 'Zaqef qatan',
    zaqef_gadol: 'Zaqef gadol',
    tipeha: 'Tipeha',
    revia: 'Revia',
    zarqa: 'Zarqa',
    pashta: 'Pashta',
    yetiv: 'Yetiv',
    tevir: 'Tevir',
    geresh: 'Geresh',
    gershayim: 'Gershayim',
    pazer: 'Pazer',
    qarne_para: 'Qarne para',
    telisha_gedola: 'Telisha gedola',
    legarmeh: 'Legarmeh',
    munah: 'Munah',
    mahpakh: 'Mahpakh',
    merkha: 'Merkha',
    merkha_kefula: 'Merkha kefula',
    darga: 'Darga',
    qadma: 'Qadma',
    telisha_qetana: 'Telisha qetana',
    galgal: 'Galgal (yerah ben yomo)',
    mayela: 'Mayela',
    oleh_ve_yored: 'Oleh ve-yored',
    revia_mugrash: 'Revia mugrash',
    shalshelet_gedola: 'Shalshelet gedola',
    shalshelet_qetana: 'Shalshelet qetana',
    tsinnor: 'Tsinnor',
    tsinnorit: 'Tsinnorit',
    dehi: 'Dehi',
    mahpakh_legarmeh: 'Mahpakh legarmeh',
    azla_legarmeh: 'Azla legarmeh',
    azla: 'Azla',
    tarha: 'Tarha',
    illuy: 'Illuy',
    atnah_hafukh: 'Atnah hafukh',
    geresh_muqdam: 'Geresh muqdam',
  } satisfies Record<AccentKey, string> as Record<string, string>,
}

register('tm', tmEn)
