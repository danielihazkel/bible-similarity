// The Hebrew half of `../head.ts` (loaded with the Hebrew interface only).
import type { hdEn } from '../head'

export const hdHe: typeof hdEn = {
  closest: 'הקרוב ביותר: {other}.',
  similar: 'הקטעים הדומים ביותר',
  read: '{label} בקורא',
  neighbourhood: 'סביב {label}',
  compare: '{a} ↔ {b}',
  compareNote: '{a} ו{b} זה לצד זה, והמילים המשותפות מסומנות.',
  bookNote: 'הפרקים, הפסוקים והפיסקאות של {book}.',
  previous: 'הקודם',
  next: 'הבא',
  missing: 'הדף לא נמצא',
  pages: {
    browse: 'ל״ט ספרי התנ״ך, לפי פרקים, פסוקים, פרשות שבוע ופיסקאות.',
    findings: 'אילו טענות על הטקסט עומדות במבחן, ואילו לא.',
    search: 'מילים, צירופים ושורשים בכל הכתובים.',
    compare: 'שני קטעים זה לצד זה, והמילים המשותפות מסומנות.',
    notebook: 'הקטעים וההערות ששמרתם.',
    about: 'איך משווים בין הקטעים, ומאין באו הטקסטים והנתונים.',
    all: 'כל עמודי האתר, ושורה על כל אחד.',
  },
  cardLines: ['לכל קטע בתנ״ך,', 'הקטעים הדומים לו ביותר'],
}
