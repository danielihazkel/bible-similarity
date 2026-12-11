// The Hebrew half of `../spelling.ts` (loaded with the Hebrew interface only).
import { countHe, numHe } from '../../fmt'
import { fp, pct1 } from '../spelling'
import type { splEn } from '../spelling'

const points = (x: number) => (x * 100).toFixed(1)

export const splHe: typeof splEn = {
  title: 'כתיב מלא וכתיב חסר',
  lede: 'העברית יכולה לכתוב תנועה באות ו או י, או להשמיט את האות: דוד ודויד, קל וקול, אלהם ואליהם. צורה היא כאן מילה בנטייה דקדוקית אחת, בלי אותיות השימוש שלפניה. היא נכתבת בשתי דרכים כשבכתיב אחד יש אם קריאה שכתיב אחר משמיט: הכתיב שבו האות הוא המלא, והאחר הוא החסר.',
  noData: 'הכתיבים לא חושבו בבנייה הזו (הריצו bsim spelling).',
  described: (words: number, forms: number, twoWays: number, occurrences: number, full: number) =>
    `${numHe(words)} מילים עבריות ב־${numHe(forms)} צורות; ${numHe(twoWays)} צורות נכתבות בשתי דרכים, ${numHe(occurrences)} פעמים בסך הכול, ${pct1(occurrences ? full / occurrences : 0)} מהן בכתיב מלא. הארמית אינה נספרת, וגם לא הקרי של כתיב.`,
  claimTitle: 'האם הספרים המאוחרים כותבים מלא יותר?',
  holds: 'אושש',
  fails: 'לא אושש',
  claim: (late: number, early: number, diff: number, nullMean: number, p: number, shuffles: number) =>
    `מן המילים שאפשר לכתוב בשתי דרכים, הספרים המאוחרים כותבים ${pct1(late)} בכתיב מלא והמוקדמים ${pct1(early)}: פער של ${points(diff)} נקודות. חלק מזה הוא אילו מילים הספר משתמש בהן, ולכן שתי קבוצות הספרים מחולקות מחדש על ההיקרויות של כל צורה לעצמה: אז הפער הוא ${points(nullMean)} נקודות בממוצע (p ${fp(p)} מתוך ${numHe(shuffles)} ערבובים).`,
  groups: (early: string, late: string) => `מוקדמים: ${early}. מאוחרים: ${late}.`,
  rest: (late: number, early: number, p: number) => `בלי המילים של התשובות הידועות שלמטה (דוד ביניהן): ${pct1(late)} מול ${pct1(early)}, p ${fp(p)}.`,
  knownTitle: 'תשובות ידועות',
  knownLede: 'נקבעו לפני ההרצה הראשונה.',
  known: (found: number, of: number) => `${numHe(found)} מתוך ${numHe(of)} כצפוי.`,
  asExpected: 'כצפוי',
  notExpected: 'לא כצפוי',
  knownSide: (books: string, full: number, n: number, side: 'spare' | 'full') => `ב${books}: ${numHe(full)} מתוך ${numHe(n)} בכתיב מלא (הצפוי: בעיקר ${side === 'full' ? 'מלא' : 'חסר'})`,
  knownCount: (full: number, expected: number) => `${countHe(full, 'כתיב מלא אחד', 'שני כתיבים מלאים', 'כתיבים מלאים')} במקרא כולו (המסורה מונה ${numHe(expected)})`,
  parallelsTitle: 'פסוקים מקבילים',
  parallels: (pairs: number, later: number, of: number, p: number | null) =>
    `במקום ששני קטעים מקבילים כותבים אותה צורה בשני כתיבים (${countHe(pairs, 'מילה אחת', 'שתי מילים', 'מילים')} בסך הכול), בדברי הימים הכתיב המלא יותר ב־${numHe(later)} מתוך ${numHe(of)} המילים המשותפות לו ולשמואל ומלכים${p === null ? ' (מעט מדי לבדיקה)' : ` (מבחן סימן, p ${fp(p)})`}.`,
  booksTitle: 'לפי ספר',
  bookCols: { book: 'ספר', n: 'מילים שנכתבות בשתי דרכים', full: 'כתיב מלא' },
  early: 'מוקדם',
  late: 'מאוחר',
  wordsTitle: 'מילים שנכתבות בשתי דרכים',
  orderLabel: 'סדר',
  orders: { n: 'הנפוצות ביותר', gap: 'מלאות יותר בספרים המאוחרים' } as Record<'n' | 'gap', string>,
  gapNote: (min: number) => `רק מילים שנכתבות לפחות ${numHe(min)} פעמים בספרים המוקדמים וגם במאוחרים.`,
  search: 'כתיב',
  searchPlaceholder: 'דויד',
  find: 'חיפוש',
  cols: { word: 'מילה', forms: 'צורות', n: 'פעמים', full: 'כתיב מלא', early: 'ספרים מוקדמים', late: 'ספרים מאוחרים' },
  share: (full: number, n: number) => (n ? `${pct1(full / n)} מתוך ${numHe(n)}` : '–'),
  open: (word: string) => `הכתיבים של ${word}`,
  none: 'אין כאן מילים.',
  page: (total: number, page: number, pages: number) => `${countHe(total, 'מילה אחת', 'שתי מילים', 'מילים')} · עמוד ${numHe(page)} מתוך ${numHe(pages)}`,
  detailTitle: 'הכתיבים שלה',
  concordance: 'כל הפסוקים של המילה',
  close: 'סגירה',
  formCols: { form: 'כתיב', kind: 'סוג', morph: 'דקדוק', n: 'פעמים', early: 'ספרים מוקדמים', late: 'ספרים מאוחרים' },
  kinds: { full: 'מלא', spare: 'חסר' },
  whereTitle: 'היכן כל כתיב עומד',
  oneWay: 'המילה הזו נכתבת בדרך אחת בלבד.',
  twoWays: 'נכתבת בשתי דרכים:',
  where: 'היכן כל כתיב עומד',
}
