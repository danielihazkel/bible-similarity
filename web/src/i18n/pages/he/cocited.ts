// The Hebrew half of `../cocited.ts` (loaded with the Hebrew interface only).
import { countHe, numHe } from '../../fmt'
import type { ccEn, CcCorpus } from '../cocited'

const fp = (p: number) => (p < 0.001 ? '< 0.001' : p < 0.1 ? p.toFixed(3) : p.toFixed(2))
const pct1 = (x: number) => `${(x * 100).toFixed(1)}%`

export const ccHe: typeof ccEn = {
  title: 'פסוקים שצוטטו יחד',
  lede: 'כשקטע אחד במשנה, בתוספתא, בתלמוד או במדרש מצטט שני פסוקים, קורא קדום העמיד אותם זה בצד זה: כדי ללמוד אחד מן האחר, כדי להוכיח דבר אחד פעמיים, כדי להשיב על אחד מן האחר. כאן הזוגות האלה, עם הקטעים שמחברים אותם, כל אחד מקושר לספריא, בעברית. הטקסטים של חז״ל עצמם אינם מוצגים.',
  source: 'הציטוטים מתוך הקישורים של ספריא',
  sourceLicence: 'CC BY 4.0',
  sourceNote: ': איזה קטע מצטט איזה פסוק.',
  noData: 'הפסוקים שצוטטו יחד לא חושבו בבנייה הזו (הריצו bsim cocited).',
  described: (citations: number, passages: number, used: number, pairs: number) =>
    `${countHe(citations, 'ציטוט אחד', 'שני ציטוטים', 'ציטוטים')} מתוך ${countHe(passages, 'קטע אחד', 'שני קטעים', 'קטעים')}; ${numHe(used)} מהם מצטטים שני פסוקים או יותר, ומהם ${countHe(pairs, 'זוג אחד', 'שני זוגות', 'זוגות')}.`,
  limits: (max: number, long: number, window: number) =>
    `קטע שמצטט יותר מ־${numHe(max)} פסוקים הוא רשימת ראיות ואינו נספר (${numHe(long)} כאלה). פסוק ופסוק שבמרחק של עד ${numHe(window)} פסוקים ממנו באותו ספר אינם זוג: זה קטע שממשיך לצטט.`,
  claimTitle: 'האם חז״ל חיברו את הדומה?',
  holds: 'אושש',
  fails: 'לא אושש',
  claim: (share: number, topK: number, canon: number, p: number, shuffles: number) =>
    `ב־${pct1(share)} מן הזוגות, פסוק אחד נמצא בין ${numHe(topK)} הפסוקים הדומים ביותר לאחר ברשימה המשולבת. כשהפסוקים מחולקים מחדש על אותם ציטוטים (כל קטע שומר על גודלו, כל פסוק על מספר ציטוטיו) השיעור הוא ${pct1(canon)}: p ${fp(p)} מתוך ${numHe(shuffles)} ערבובים.`,
  stricter: (book: number, p: number) => `בחלוקה מחדש בתוך כל ספר בלבד, כך שכל קטע עדיין מצטט את הספרים שהוא מצטט: ${pct1(book)}, p ${fp(p)}.`,
  rest: (share: number) =>
    `שאר ${pct1(1 - share)} הם הזוגות שהרשימות אינן רואות: מה שמחבר אותם הוא מילה משותפת, עניין הלכתי, טיעון. אלה מהם שצוטטו יחד יותר מפעם אחת הם כיווני החיפוש שלמטה.`,
  knownTitle: 'זוגות שהמסורת קוראת יחד',
  knownLede: 'נקבעו לפני ההרצה הראשונה; כל אחד מהם אמור להימצא בין הזוגות.',
  known: (found: number, of: number) => `נמצאו ${numHe(found)} מתוך ${numHe(of)}.`,
  found: 'נמצא',
  missing: 'לא נמצא',
  longOnly: 'רק בקטע שלא נספר, כי הוא רשימה',
  inPassages: (n: number) => countHe(n, 'קטע אחד', 'שני קטעים', 'קטעים'),
  goldTitle: 'כקבוצת זהב',
  goldLede: (pairs: number, queries: number, also: number | null) =>
    `הזוגות שבין שני ספרים הם קבוצת זהב שאף עורך של הפניות לא בחר. בספרי הפיתוח: ${countHe(pairs, 'זוג אחד', 'שני זוגות', 'זוגות')} (בשני הכיוונים) של ${countHe(queries, 'פסוק אחד', 'שני פסוקים', 'פסוקים')}${also === null ? '' : `; ספריא מקשרת גם ${pct1(also)} מהם`}. הרשימות נמדדות מולה כמו מול הקישורים של ספריא. היא לדיווח בלבד: אף מודל אינו מאומן עליה.`,
  goldCols: { list: 'רשימה', once: 'צוטטו יחד פעם אחת או יותר', twice: 'פעמיים או יותר', sefaria: 'הקישורים של ספריא' },
  goldPairs: (n: number) => `${numHe(n)} זוגות`,
  pairsTitle: 'הזוגות',
  corpora: { mishnah: 'משנה', tosefta: 'תוספתא', bavli: 'בבלי', yerushalmi: 'ירושלמי', midrash: 'מדרש' } as Record<CcCorpus, string>,
  corpusLabel: 'מצוטטים ב',
  allCorpora: 'הכול',
  leastLabel: 'צוטטו יחד',
  least: { 1: 'פעם אחת או יותר', 2: 'פעמיים או יותר', 3: 'שלוש פעמים או יותר' } as Record<number, string>,
  fusedLabel: 'ברשימה המשולבת',
  fused: { all: 'גם וגם', in: 'כן', out: 'לא' } as Record<'all' | 'in' | 'out', string>,
  knownOnly: 'רק מה שנקבע מראש',
  between: 'משני ספרים בלבד',
  page: (total: number, page: number, pages: number) => `${countHe(total, 'זוג אחד', 'שני זוגות', 'זוגות')} · עמוד ${numHe(page)} מתוך ${numHe(pages)}`,
  none: 'אין כאן זוגות.',
  times: (n: number) => countHe(n, 'קטע אחד', 'שני קטעים', 'קטעים'),
  rank: (r: number) => `דרגה ${numHe(r)} ברשימה המשולבת`,
  unranked: 'לא ברשימה המשולבת',
  sefaria: 'מקושרים גם בספריא',
  knownTag: (where: string) => `נקבע מראש (${where})`,
  sourcesLabel: 'צוטטו יחד ב',
  more: (n: number) => `ועוד ${numHe(n)}`,
  onSefaria: '(בספריא, בלשונית חדשה)',
}
