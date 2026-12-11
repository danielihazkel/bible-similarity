// Interface strings of full and defective spelling (DESIGN.md §16.95, D169). English first,
// Hebrew typed against it.

import { countEn, numEn } from '../fmt'
import { register } from '../en'

export const fp = (p: number) => (p < 0.001 ? '< 0.001' : p < 0.1 ? p.toFixed(3) : p.toFixed(2))
export const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`
const points = (x: number) => (x * 100).toFixed(1)

export const splEn = {
  title: 'Full and defective spelling',
  lede: 'Hebrew can write a vowel with ו or י, or leave the letter out: דוד and דויד, קל and קול, אלהם and אליהם. A form here is a word in one grammatical shape, its prefixes set aside. It is written two ways when one spelling has a vowel letter that another leaves out: the spelling with the letter is the full one, the other the defective one.',
  noData: 'The spellings were not computed in this build (run bsim spelling).',
  described: (words: number, forms: number, twoWays: number, occurrences: number, full: number) =>
    `${numEn(words)} Hebrew words in ${numEn(forms)} forms; ${numEn(twoWays)} forms are written two ways, ${numEn(occurrences)} times in all, ${pct1(occurrences ? full / occurrences : 0)} of them full. Aramaic is left out, and so is the qere of a ketiv.`,
  claimTitle: 'Do the late books write fuller?',
  holds: 'Borne out',
  fails: 'Not borne out',
  claim: (late: number, early: number, diff: number, nullMean: number, p: number, shuffles: number) =>
    `Of the words that can be written two ways, the late books write ${pct1(late)} full and the early ones ${pct1(early)}: ${points(diff)} points apart. Some of that is which words a book uses, so the two groups of books are dealt again over each form’s own occurrences: then the gap is ${points(nullMean)} points on average (p ${fp(p)} over ${numEn(shuffles)} shuffles).`,
  groups: (early: string, late: string) => `Early: ${early}. Late: ${late}.`,
  rest: (late: number, early: number, p: number) => `Without the words of the known answers below (דוד among them): ${pct1(late)} against ${pct1(early)}, p ${fp(p)}.`,
  knownTitle: 'Known answers',
  knownLede: 'Fixed before the first run.',
  known: (found: number, of: number) => `${numEn(found)} of ${numEn(of)} as expected.`,
  asExpected: 'as expected',
  notExpected: 'not as expected',
  knownSide: (books: string, full: number, n: number, side: 'spare' | 'full') => `in ${books}: ${numEn(full)} of ${numEn(n)} full (expected: mostly ${side === 'full' ? 'full' : 'defective'})`,
  knownCount: (full: number, expected: number) => `${countEn(full, 'full spelling', 'full spellings')} in the whole Bible (the Masorah counts ${numEn(expected)})`,
  parallelsTitle: 'Parallel verses',
  parallels: (pairs: number, later: number, of: number, p: number | null) =>
    `Where two parallel passages have the same form in two spellings (${countEn(pairs, 'word', 'words')} in all), Chronicles has the fuller one in ${numEn(later)} of the ${numEn(of)} it shares with Samuel and Kings${p === null ? ' (too few to test)' : ` (sign test p ${fp(p)})`}.`,
  booksTitle: 'By book',
  bookCols: { book: 'Book', n: 'Words written two ways', full: 'Full' },
  early: 'early',
  late: 'late',
  wordsTitle: 'Words written two ways',
  orderLabel: 'Order',
  orders: { n: 'Most written', gap: 'Fuller in the late books' } as Record<'n' | 'gap', string>,
  gapNote: (min: number) => `Only words written at least ${numEn(min)} times in the early books and in the late ones.`,
  search: 'A spelling',
  searchPlaceholder: 'דויד',
  find: 'Find',
  cols: { word: 'Word', forms: 'Forms', n: 'Times', full: 'Full', early: 'Early books', late: 'Late books' },
  share: (full: number, n: number) => (n ? `${pct1(full / n)} of ${numEn(n)}` : '–'),
  open: (word: string) => `The spellings of ${word}`,
  none: 'No word here.',
  page: (total: number, page: number, pages: number) => `${countEn(total, 'word', 'words')} · page ${numEn(page)} of ${numEn(pages)}`,
  detailTitle: 'Its spellings',
  concordance: 'every verse of this word',
  close: 'Close',
  formCols: { form: 'Spelling', kind: 'Kind', morph: 'Grammar', n: 'Times', early: 'Early books', late: 'Late books' },
  kinds: { full: 'full', spare: 'defective' },
  whereTitle: 'Where each stands',
  oneWay: 'This word is written one way only.',
  // on the concordance page
  twoWays: 'Written two ways:',
  where: 'where each stands',
}

register('spl', splEn)
