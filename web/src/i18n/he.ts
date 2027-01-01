// The interface's Hebrew messages (DESIGN.md §11.1); same shape as `en.ts`, checked by tsc.
//
// Glossary (keep terms consistent across the viewer):
//   verse פסוק · chapter פרק · pericope פיסקה (פתוחה / סתומה) · parasha פרשה · book ספר
//   lemma ערך (ערך מילוני) · Strong's סטרונג · similarity דמיון · parallel מקבילה
//   lexical מילולי · semantic סמנטי · fused משולב · structural מבני · domain (semantic domain) תחום
//   te'amim טעמים · niqqud ניקוד · colon / verse half צלע · Leitwort מילה מנחה
//   cross-reference הפניה · Sefaria ספריא

import { hebrewNumeral } from '../lib/hebrew'
import { countHe, inHe, numHe } from './fmt'
import type { Messages } from './en'
import { ovHe } from './pages/he/overview'
import { parHe } from './pages/he/parallels'
import { patHe } from './pages/he/patterns'
import { domHe } from './pages/he/domains'
import { senHe } from './pages/he/senses'
import { datHe } from './pages/he/dating'
import { labHe } from './pages/he/labels'
import { synHe } from './pages/he/syntax'
import { borHe } from './pages/he/borrowing'
import { dosHe } from './pages/he/dossier'
import { divHe } from './pages/he/divisions'
import { kqHe } from './pages/he/ketiv'
import { citHe } from './pages/he/citations'
import { mirHe } from './pages/he/mirrors'
import { metHe } from './pages/he/meter'
import { rootHe } from './pages/he/roots'
import { readerHe } from './pages/he/reader'
import { pentHe } from './pages/he/pentateuch'
import { dlgHe } from './pages/he/dialogue'
import { fmHe } from './pages/he/forms'
import { gmHe } from './pages/he/gematria'
import { elsHe } from './pages/he/els'
import { glHe } from './pages/he/gematriaLinks'
import { cphHe } from './pages/he/ciphers'
import { msrHe } from './pages/he/masorah'
import { paHe } from './pages/he/placeArc'
import { plkHe } from './pages/he/placeLinks'
import { plsHe } from './pages/he/placeLists'
import { geoHe, plHe } from './pages/he/places'
import { gtHe } from './pages/he/genealogy'
import { qryHe } from './pages/he/query'
import { dvHe } from './pages/he/divine'
import { etyHe } from './pages/he/etiologies'
import { brkHe } from './pages/he/brackets'
import { rtHe } from './pages/he/retold'
import { hfHe } from './pages/he/haftarot'
import { rcHe } from './pages/he/reception'
import { sfHe } from './pages/he/sourceFind'
import { prcHe } from './pages/he/precision'
import { nbhHe } from './pages/he/neighbourhood'
import { theoHe } from './pages/he/theophoric'
import { mlHe } from './pages/he/mainline'
import { prophHe } from './pages/he/prophetic'
import { lawsHe } from './pages/he/laws'
import { ccHe } from './pages/he/cocited'
import { wtHe } from './pages/he/witnesses'
import { chHe } from './pages/he/chronology'
import { smHe } from './pages/he/sums'
import { vcHe } from './pages/he/vocabulary'
import { splHe } from './pages/he/spelling'
import { tmHe } from './pages/he/teamim'
import { glossHe } from './pages/he/glossary'
import { frHe } from './pages/he/front'
import { hdHe } from './pages/he/head'
import { trHe } from './pages/he/tours'
import { wkHe } from './pages/he/week'
import { fwHe } from './pages/he/frameworks'
import { bnHe } from './pages/he/binomials'
import { wbHe } from './pages/he/workbench'
import { nbHe } from './pages/he/notebook'
import { psaHe } from './pages/he/psalms'
import { refHe } from './pages/he/refrains'
import { echoHe } from './pages/he/echoes'
import { findHe } from './pages/he/findings'

const num = (n: number) => n.toLocaleString('he-IL')
/** Hebrew counts: one, two (dual-like forms) and many. */
const pl = (n: number, one: string, two: string, many: string) =>
  n === 1 ? one : n === 2 ? two : `${num(n)} ${many}`

const unitTypes: Record<string, string> = { verse: 'פסוק', chapter: 'פרק', pericope: 'פיסקה', parasha: 'פרשה' }
const unitTypesPlural: Record<string, string> = { verse: 'פסוקים', chapter: 'פרקים', pericope: 'פיסקאות', parasha: 'פרשות' }
const similarOf: Record<string, string> = {
  verse: 'פסוקים דומים',
  chapter: 'פרקים דומים',
  pericope: 'פיסקאות דומות',
  parasha: 'פרשות דומות',
}
const unitTypesThis: Record<string, string> = { verse: 'מהפסוק', chapter: 'מהפרק', pericope: 'מהפיסקה', parasha: 'מהפרשה' }

export const he: Messages = {
  locale: 'he',
  num,
  pct: (x: number) => `${Math.round(x * 100)}%`,

  cv: (c: number, v: number) => `${hebrewNumeral(c)}:${hebrewNumeral(v)}`,

  site: {
    name: 'מקבילות בתנ״ך',
    skip: 'דילוג לתוכן',
    menu: 'תפריט',
    mainNav: 'ראשי',
    copyLink: 'העתקת קישור',
    copied: 'הועתק',
    copyLinkTitle: 'העתקת קישור לתצוגה הזאת',
    textDisplay: 'תצוגת הטקסט',
    display: 'תצוגה',
    displayTitle: 'תצוגת הטקסט, ערכת צבעים וקישור לתצוגה הזאת',
    theme: 'ערכת צבעים',
    themes: { auto: 'אוטומטי', light: 'בהיר', dark: 'כהה' },
    themeAuto: 'בהיר או כהה, לפי הגדרת המערכת שלכם',
    pinned: 'נעוצים',
    pin: (page: string) => `נעיצת העמוד „${page}”`,
    pinTitle: 'נעיצת העמוד הזה: הוא יישאר במרחק לחיצה אחת, בתפריט „נעוצים”',
    unpinTitle: 'העמוד נעוץ. לחצו כדי להוציא אותו מתפריט „נעוצים”',
    allPages: 'כל העמודים',
    footer: {
      display: 'טקסט התצוגה: ספריא,',
      mam: 'מקרא על פי המסורה',
      lemmas: 'ערכים ומורפולוגיה:',
      wlc: '(WLC בנחלת הכלל, מורפולוגיה CC BY 4.0). הפניות: ספריא; OpenBible.info ‏(CC-BY) להערכה. לשימוש אישי ולמחקר.',
      lexicon: 'מובני מילים ותחומי משמעות: SDBH של חבר אגודות התנ״ך (CC BY-SA 4.0); סוגי שמות: OpenScriptures HebrewLexicon ‏(CC BY 4.0).',
      syntax: 'פסוקיות, צירופים ודיבור: ETCBC, ‏BHSA ‏(CC BY-NC 4.0).',
    },
    notFound: 'הדף לא נמצא',
    notFoundHint: 'חפשו קטע, מילה, אדם, מקום או עמוד:',
    chapterOf: (book: string, chapter: number) => `${book} ${hebrewNumeral(chapter)}`,
    bookLength: (book: string, n: number) => `${inHe(book)} יש ${countHe(n, 'פרק אחד', 'שני פרקים', 'פרקים')}. האחרון:`,
    chapterLength: (chapter: string, n: number) => `${inHe(chapter)} יש ${countHe(n, 'פסוק אחד', 'שני פסוקים', 'פסוקים')}. הפרק כולו:`,
    backToBooks: 'חזרה לספרים',
  },

  navSections: {
    poetryForm: 'שירה וצורה',
    wordsNames: 'מילים ושמות',
    lettersNumbers: 'אותיות ומספרים',
    narrative: 'סיפור',
  },

  nav: {
    browse: 'עיון',
    findings: 'ממצאים',
    search: 'חיפוש',
    compare: 'השוואה',
    about: 'אודות',
    parallels: 'מקבילות',
    patterns: 'דפוסים',
    overview: 'מבט־על',
    discoveries: { label: 'תגליות', hint: 'זוגות חזקים שאין להם קישור בספריא' },
    labels: { label: 'התוויות שלכם', hint: 'זוגות ששפטתם: קבוצת זהב שלישית' },
    borrowing: { label: 'מי שאל ממי', hint: 'איזה צד של מקבילה נראה מאוחר' },
    phrases: { label: 'צירופים', hint: 'רצפי מילים משותפים' },
    sequences: { label: 'רצפים', hint: 'קטעים מקבילים פסוק אחר פסוק' },
    synopses: { label: 'סינופסיס', hint: 'שלושה קטעים מקבילים או יותר זה לצד זה, פסוק אחר פסוק' },
    changes: { label: 'שינויים', hint: 'במה נבדלים קטעים מקבילים' },
    typescenes: { label: 'רצפי פעולות', hint: 'אותן פעולות באותו סדר' },
    citations: { label: 'ציטוטים', hint: '"ככתוב", "כדבר יהוה": אל מה הן מפנות' },
    sourceFind: { label: 'מאתר המקורות', hint: 'הדביקו טקסט עברי: הצירופים שהוא לוקח מן המקרא, כל אחד עם פסוקו' },
    structure: { label: 'מבנה', hint: 'מסגרת, כיאזם, מילים מנחות' },
    acrostics: { label: 'אקרוסטיכונים', hint: 'שורות לפי סדר הא״ב' },
    divisions: { label: 'חלוקות', hint: 'האם הפיסקאות והפרקים נופלים במקום שבו הטקסט פונה?' },
    ketiv: { label: 'כתיב וקרי', hint: 'מה שכתוב לעומת מה שנקרא' },
    roots: { label: 'שורשים', hint: 'מילים מאותו שורש זו לצד זו; השורשים המנחים של פרק' },
    refrains: { label: 'פזמונים חוזרים', hint: 'צירופים החוזרים בתוך קטע' },
    notebook: 'מחברת',
    query: { label: 'חיפוש תבניות', hint: 'חיפוש מבנה: ערך, שורש, צורה ותחביר, מילה אחר מילה' },
    workbench: { label: 'שולחן עבודה', hint: 'השוואת שתי קבוצות פסוקים; בדיקת תבנית משלכם' },
    forms: { label: 'מספרים ורשימות', hint: 'שלושה וארבעה: משלים מספריים מדורגים; רשימות יוחסין ורשימות אחרות' },
    gematria: { label: 'גימטריה', hint: 'ערכי אותיות: מה שווה למה' },
    gematriaLinks: { label: 'שווים במספר, קרובים במשמעות?', hint: 'האם מילים שוות בגימטריה קרובות במשמעותן? המספרים של בראשית א:א' },
    divine: { label: 'שמות האל', hint: 'יהוה ואלהים פרק אחר פרק: היכן התמהיל משתנה, הקובץ האלוהיסטי שבתהלים' },
    etiologies: { label: 'מדרשי שמות', hint: 'שמות שהכתוב נותן, והמילה בפסוק שנשמעת כמו השם' },
    brackets: { label: 'חזרה מקשרת', hint: 'משפט שחוזר אחרי קטע: האם הקטע קוטע את הסיפור?' },
    retold: { label: 'דיבור שמסופר שוב', hint: 'מה משתנה כשדבר שנאמר מסופר שוב, בפי דובר אחר או כמעשה' },
    mainline: { label: 'הקו העלילתי', hint: 'שרשרת וי״ו ההיפוך של הסיפור, והיכן היא נעצרת לרקע' },
    haftarot: { label: 'הפטרות', hint: 'ההפטרה של כל פרשה: היכן המערכות מדרגות אותה בין כל פרקי הנביאים' },
    reception: { label: 'בעיני חז״ל', hint: 'היכן המשנה והתלמודים מצטטים את המקרא: הספרים, הפרקים והפסוקים הנקראים ביותר' },
    witnesses: { label: 'עדי נוסח אחרים', hint: 'התורה השומרונית ומגילות מדבר יהודה מול נוסח המסורה, מילה במילה' },
    binomials: { label: 'צמדי מילים', hint: 'מילים שמחוברות בו׳ בסדר קבוע (שמים וארץ): הקצרה ראשונה, ההיפוכים של הספרים המאוחרים' },
    frameworks: { label: 'המסגרות של הסיפור', hint: 'מחזור השופטים רכיב אחר רכיב, וההערכה ונוסחת המלכות של כל מלך' },
    chronology: { label: 'מניין השנים', hint: 'השנים מאדם כפי שהפסוקים מונים אותן, ומלכי שתי הממלכות מול הסנכרונים שביניהם' },
    week: { label: 'פרשת השבוע', hint: 'הפרשה של השבת הקרובה, ההפטרה שלה ומה שהניתוחים מצאו בה' },
    tours: { label: 'סיורים מודרכים', hint: 'ארבעה סיורים קצרים בממצאים החזקים, משפט על כל עמוד' },
    glossary: { label: 'מילון מונחים', hint: 'מונחי הסטטיסטיקה והחיפוש שהעמודים משתמשים בהם (p, q, G², nDCG …), כל אחד בכמה מילים' },
    spelling: { label: 'כתיב מלא וחסר', hint: 'מילים שנכתבות עם אם קריאה ובלעדיה (דוד, דויד): לפי ספר, ומלא יותר בספרים המאוחרים' },
    vocabulary: { label: 'אוצר המילים', hint: 'מילים חדשות ספר אחר ספר מול חוק היפס, מילים יחידאיות, השימוש הראשון בכל מילה' },
    sums: { label: 'האם החשבון מסתדר?', hint: 'רשימות מול הסכומים שהכתוב נותן (במדבר א, עזרא ב), והמספרים של כתובים מקבילים' },
    els: { label: 'אותיות בדילוג שווה', hint: 'שמות בדילוג שווה בתורה, נספרים מול ערבובים: אין צפנים' },
    ciphers: { label: 'אתב״ש ואלב״ם', hint: 'שמות שמוסתרים בהמרת אותיות: בבל שנכתבת ששך' },
    masorah: { label: 'מניין המסורה', hint: 'האות, התיבה והפסוק שבאמצע התורה, ומספר הפסוקים בכל ספר, כפי שנמנים בנוסח הזה' },
    psalms: { label: 'תהלים', hint: 'סוגי גונקל מן הצורה הנמנית; היכן פונות הקינות' },
    cocited: { label: 'צוטטו יחד', hint: 'שני פסוקים שקטע אחד במשנה, בתלמוד או במדרש מצטט: הזוגות, מקורותיהם, ואלה שהרשימות מחמיצות' },
    laws: { label: 'קובצי החוקים', hint: 'ספר הברית, קובץ הקדושה וחוקי דברים: צורת כל חוק, החוקים שניתנו שוב, זה בצד זה' },
    teamim: { label: 'טעמי המקרא', hint: 'כל טעם בשמו: הנדירים מילה אחר מילה, מנייני המסורת, פסוקים שטעמיהם דומים' },
    prophetic: { label: 'צורות נבואיות', hint: 'נוסחת השליח, דברי „הוי”, נבואות על הגויים, הריב, ההקדשה לנבואה' },
    poetry: { label: 'שירה', hint: 'צלעות פסוק מקבילות' },
    wordplay: { label: 'משחקי לשון', hint: 'מילים בעלות צליל דומה' },
    names: { label: 'שמות', hint: 'אנשים ומקומות' },
    domains: { label: 'תחומים', hint: 'מילים לפי משמעות: שדות סמנטיים' },
    map: { label: 'מפה', hint: 'יחידות לפי משמעות, קרבה בין ספרים' },
    places: { label: 'מקומות על המפה', hint: 'היכן שוכנים המקומות שהכתוב מזכיר' },
    placeLists: { label: 'רשימות המקומות על פני הארץ', hint: 'האם המסעות, הגבולות ורשימות הערים מסודרים על המפה?' },
    placeArc: { label: 'הקשת הגאוגרפית', hint: 'היכן מתרחש כל פרק, ולאן הסיפור נע' },
    placeLinks: { label: 'נזכרים יחד, שוכנים יחד?', hint: 'האם מקומות שהכתוב מזכיר יחד שוכנים יחד?' },
    genealogy: { label: 'אילן היוחסין', hint: 'כל מי שהכתוב מזכיר, הורה אחר הורה, עם הפסוקים שאומרים זאת' },
    network: { label: 'רשת', hint: 'קהילות הדים, הקטעים המהדהדים ביותר, מי מהדהד את מי' },
    style: { label: 'סגנון', hint: 'סטילומטריה ומעברי סגנון' },
    shifts: { label: 'תזוזות', hint: 'מילים שמשמשות אחרת לאורך התנ״ך' },
    language: { label: 'לשון', hint: 'פרופיל עברית מקראית מאוחרת לכל פרק' },
    pentateuch: { label: 'מקורות התורה', hint: 'חלוקה בלתי מונחית של בראשית–במדבר ל־P ולא P, מול P של המבקרים' },
    speech: { label: 'מי מדבר', hint: 'סיפור ודיבור ישיר, והדוברים' },
    eval: { label: 'הערכה', hint: 'עד כמה נמצאות הפניות ידועות' },
  },

  status: {
    loading: 'טוען…',
    notFound: 'לא נמצא:',
    unreachable: (msg: string) => `אין גישה ל־API ‏(${msg}). האם \`bsim serve\` פועל?`,
    apiUnreachable: 'אין גישה ל־API',
    couldNotLoad: (what: string) => `לא ניתן לטעון את ${what}`,
    notComputed: (stage?: string) =>
      stage ? `לא חושב בבנייה זו: הריצו ⁦\`bsim ${stage}\`⁩ ואז ⁦\`bsim build-db\`⁩.` : 'לא חושב בבנייה זו.',
    staleChunk: 'לא ניתן לטעון את הדף: הממשק עודכן מאז שהלשונית נפתחה.',
    crashed: (msg: string | undefined) => `משהו השתבש בהצגת הדף${msg ? `: ${msg}` : ''}.`,
    reload: 'טעינה מחדש',
  },

  server: {
    personalOff: 'אתר זה אינו שומר תוויות או מחברת: זהו עותק לקריאה בלבד של התוצאות.',
    encoderOff: 'חיפוש סמנטי ומשולב אינם זמינים באתר זה; חיפוש מילולי זמין.',
  },

  offline: {
    notice: 'אין חיבור לרשת: דפים ותשובות שכבר נפתחו זמינים, והשאר ימתין לחיבור.',
    update: 'גרסה חדשה של הממשק מוכנה.',
    notSaved: 'הדף לא נפתח לפני שהחיבור נותק, ולכן תשובותיו לא נשמרו כאן; הוא ייטען כשהחיבור יחזור.',
    notSavedShort: 'לא נשמר לשימוש ללא חיבור',
  },

  pager: {
    label: 'עמודים',
    previous: '→ הקודם',
    next: 'הבא ←',
    page: 'עמוד',
    of: (n: number) => `מתוך ${n}`,
    pageOf: (n: number) => `עמוד (מתוך ${n})`,
    go: 'מעבר',
    pastEnd: (page: number, last: number) =>
      `עמוד ${page} נמצא אחרי סוף הרשימה (${last === 1 ? 'עמוד אחד' : `${last} עמודים`}).`,
    lastPage: 'מעבר לעמוד האחרון',
  },

  units: {
    type: (t: string) => unitTypes[t] ?? t,
    plural: (t: string) => unitTypesPlural[t] ?? t,
    noun: (t: string) => unitTypes[t] ?? t,
    verses: (n: number) => pl(n, 'פסוק אחד', 'שני פסוקים', 'פסוקים'),
    chapterN: (n: number) => `פרק ${n}`,
    chaptersShort: (n: number) => `${n} פר׳`,
    sections: { Torah: 'תורה', Prophets: 'נביאים', Writings: 'כתובים' },
    sectionsHe: { Torah: 'תורה', Prophets: 'נביאים', Writings: 'כתובים' },
    tabs: { chapters: 'פרקים', verses: 'פסוקים', parashot: 'פרשות', pericopes: 'פיסקאות' },
    markers: { pe: 'פ פתוחה', samekh: 'ס סתומה' },
    unknownBook: 'ספר לא מוכר.',
    unitType: 'סוג יחידה',
    similarVerses: (ref: string) => `${ref}: פסוקים דומים`,
    book: 'ספר',
    books: 'ספרים',
    context: 'הקשר',
  },

  modes: {
    label: 'סוג דמיון',
    names: { lexical: 'מילולי', semantic: 'סמנטי', fused: 'משולב', structural: 'מבני', domain: 'תחומים', syntax: 'פסוקיות', teamim: 'טעמים' },
    hints: {
      lexical: 'אותן מילים, בכל צורה; מילים נדירות נחשבות יותר.',
      semantic: 'משמעות דומה, גם במילים אחרות.',
      fused: 'הניסוח והמשמעות יחד: מה שגבוה בשניהם בא ראשון.',
      structural: 'אותו דקדוק, בכל מילים: אותו רצף של שמות ופעלים באותן צורות.',
      domain: 'אותם נושאים, בכל מילים: תנועה, חולשה, מים וכיוצא בהם.',
      syntax: 'משפטים הבנויים באותה דרך, בכל מילים.',
      teamim: 'אותם טעמי המקרא, בכל מילים. לפסוקים בלבד.',
    },
    how: 'איך זה מחושב',
    methods: {
      lexical: 'BM25 / TF-IDF על ערכי OSHB, נוסחאות קבועות במשקל מופחת.',
      semantic: 'שיכונים של BEREL, מודל שפה לעברית שאומן גם על מקבילות ידועות, בהשוואת CSLS.',
      fused: 'הרשימה המילולית והרשימה הסמנטית, במיזוג משוקלל לפי דרגה הפוכה. הציון נגזר מן המקומות בשתי הרשימות, ולא ממידת הדמיון בין הקטעים.',
      structural: 'BM25 / TF-IDF על n-גרמים של צורות: חלק דיבור, בניין וזמן, מצב.',
      domain: 'BM25 / TF-IDF על התחום הסמנטי של כל מילה בהקשרה לפי SDBH.',
      syntax: 'BM25 / TF-IDF על הפסוקיות של BHSA: סוגיהן, תפקידי הצירופים בסדרם, סיפור או דיבור.',
      teamim: 'BM25 על רצפים של טעמי הפסוק, כ״א הספרים וספרי אמ״ת לחוד.',
    },
    score: (mode: string) => `ציון ${mode}`,
    top: 'מובילים',
    exclude: {
      neighbors: 'הסתרת שכנים ±2',
      chapter: 'הסתרת אותו פרק',
      book: 'הסתרת אותו ספר',
      known: 'הסתרת המקושרים בספריא',
    },
    hide: 'הסתרה',
    hideTitle: 'השמטת יחידות מן הרשימה: שכני הפסוק, הפרק או הספר שלו, זוגות שספריא מקשרת',
    textModes: { teamim: 'ניקוד וטעמים', niqqud: 'ניקוד בלבד', consonants: 'אותיות בלבד' },
  },

  rank: {
    lex: 'לפי הניסוח',
    sem: 'לפי המשמעות',
    phr: 'לפי צירופים משותפים',
    notInTop: (k: number) => `לא בין ${k} המובילים`,
    place: (rank: number, k: number) => `מקום ${rank} מתוך ${k}`,
  },

  narrow: {
    label: 'סינון',
    title: 'בחירת הקטעים שברשימה והסדר שלהם',
    within: 'היכן',
    everywhere: 'כל התנ״ך',
    whole: (section: string) => `כל ${{ תורה: 'התורה', נביאים: 'הנביאים', כתובים: 'הכתובים' }[section] ?? section}`,
    close: 'קרבה',
    closeness: { all: 'הכול', clear: 'דמיון מסוים ומעלה', strong: 'הקרובים ביותר בלבד' },
    order: 'סדר',
    orders: { closest: 'מן הקרוב אל הרחוק', canon: 'סדר הכתובים' },
    matching: (n: number, of: number) => `${n} מתוך ${of} הקטעים הקרובים ביותר מתאימים לסינון.`,
    none: 'אף אחד מן הקטעים הקרובים ביותר אינו מתאים לסינון.',
  },

  close: {
    levels: {
      same: 'ניסוח כמעט זהה',
      much: 'ניסוח משותף רב',
      meaning: 'קרובים במשמעות',
      some: 'דמיון מסוים',
      loose: 'קשר רופף',
    },
    hints: {
      same: 'רוב הניסוח נמצא בשני הקטעים.',
      much: 'חלק גדול מן הניסוח נמצא בשני הקטעים.',
      meaning: 'הניסוח שונה, אבל המשמעות קרובה.',
      some: 'יש דמיון מסוים בניסוח או במשמעות.',
      loose: 'מעט מן המשותף: הקטע מופיע כאן כי אין הרבה קטעים קרובים ממנו.',
    },
    details: 'פירוט',
    share: (pct: number) => `ניסוח משותף: ${pct}%, כשמילים נדירות נחשבות יותר.`,
    words: 'המילים הנדירות ביותר בשניהם:',
    caveat: 'דמיון לבדו אינו מוכיח שקטע אחד מצטט את האחר.',
  },

  q: (q: number) => (q < 0.001 ? 'q < 0.001' : `q = ${q < 0.01 ? q.toFixed(3) : q.toFixed(2)}`),
  granularity: { verse: 'פסוק אחר פסוק', colon: 'צלע אחר צלע' },

  diff: {
    marks: 'סימוני שינויים',
    ops: {
      substitution: { label: 'הוחלף', hint: 'מילה (ערך) אחרת באותו מקום' },
      added: { label: 'נוסף', hint: 'רק בקטע המאוחר' },
      omitted: { label: 'הושמט', hint: 'רק בקטע המוקדם' },
      moved: { label: 'הוזז', hint: 'הושמט במקום אחד ונוסף במקום אחר' },
      form: { label: 'צורה אחרת', hint: 'אותו ערך, בתחילית, סיומת או נטייה אחרת' },
      spelling: { label: 'כתיב', hint: 'אותה מילה, בכתיב מלא או חסר (ו / י)' },
    },
    tooDifferent: 'שונים מדי לסימון מילה במילה.',
    tooDifferentShare: (share: number) =>
      `שונים מדי לסימון מילה במילה (${Math.round(share * 100)}% מהמילים שומרות על הערך).`,
    keepShare: (share: number) => `${Math.round(share * 100)}% מהמילים שומרות על הערך; A נקרא כקטע המוקדם.`,
    loadFailed: 'לא ניתן לטעון את השינויים.',
    aligning: 'מיישר מילים…',
  },

  hit: {
    phraseTitle: (n: number, score: string) => `צירוף משותף מיושר: ${n} ערכים, ציון ${score}`,
    phrase: (n: number) => `צירוף · ${n}`,
    cocited: (n: number) => `צוטטו יחד · ${n}`,
    cocitedTitle: (n: number) => `${countHe(n, 'קטע אחד בספרות חז״ל מצטט', 'שני קטעים בספרות חז״ל מצטטים', 'קטעים בספרות חז״ל מצטטים')} את שני הפסוקים יחד: להצגתם`,
    unpin: 'ביטול נעיצה',
    changes: 'שינויים',
    sharedWords: 'מילים משותפות',
    keepChanges: 'השארת השינויים מסומנים',
    keepShared: 'השארת המילים המשותפות מודגשות',
    compare: 'השוואה',
    compareTitle: 'השוואה זה לצד זה',
    read: 'קריאה',
    readTitle: 'קריאה בתוך הפרק, בקורא',
    moreVerses: (n: number) => ` … (${n} פסוקים)`,
    markBy: 'סימון מילים לפי',
  },

  toast: {
    region: 'שמירות והסרות',
    saved: 'נשמר',
    undo: 'ביטול הפעולה',
    dismiss: 'סגירה',
    failed: 'השמירה נכשלה:',
    offline: 'אין חיבור',
  },

  copy: {
    ref: 'העתקת ההפניה',
    refTitle: 'העתקת ההפניה של הקטע הזה',
    text: 'העתקת הטקסט',
    textTitle: 'העתקת הטקסט העברי כפי שתצוגת הטקסט מראה אותו',
  },

  lemmas: {
    finding: 'מחפש מילים משותפות…',
    none: 'אין ערכי תוכן משותפים.',
    shared: 'ערכים משותפים',
    strongs: (lemma: string, formula: boolean) => `סטרונג ${lemma}${formula ? ' (רק בתוך נוסחה חוזרת)' : ''}`,
    allVerses: (lemma: string) => `סטרונג ${lemma}: כל הפסוקים`,
    strongsTag: (lemma: string) => `סטרונג ${lemma}`,
  },

  word: {
    panel: 'ניתוח מילה',
    close: 'סגירה',
    unaligned: 'אין מילת OSHB המיושרת למילה הזאת.',
    verses: (n: number) => `${n} פסוקים`,
    clickHint: 'לחיצה על מילה מציגה את המורפולוגיה והקונקורדנציה שלה.',
    layers: 'מה השכבות אומרות על המילה הזאת',
    pause: 'הפסק',
    ketiv: 'כתיב',
  },

  link: {
    untyped: 'ללא סוג',
    verseTitle: (types: string) => `ספריא מקשרת בין הפסוקים (${types})`,
    passageTitle: (types: string) => `קישור של ספריא ברמת הקטע מכסה את הזוג (${types})`,
    verse: 'קישור בספריא',
    passage: 'קטע בספריא',
  },

  jump: {
    open: 'מעבר אל…',
    openTitle: 'מעבר אל קטע, מילה, מקום, אדם או עמוד (Ctrl+K)',
    label: 'מעבר אל קטע, מילה, מקום, אדם או עמוד',
    placeholder: 'בראשית א · Gen 1:1 · שלום · 7965 · = 318 · חברון · יפתח · רשת',
    passage: 'קטע',
    places: 'מקומות על המפה',
    people: 'אנשים באילן היוחסין',
    place: (kind: string | null, verses: string, first: string) => `${kind ? `${kind} · ` : ''}${verses} · לראשונה ב־${first}`,
    words: 'מילים',
    pages: 'עמודים',
    search: 'חיפוש בטקסט',
    searchFor: (q: string) => `חיפוש בטקסט: „${q}”`,
    gematria: 'גימטריה',
    gematriaOf: (q: string) => `ערך האותיות: ${q}`,
    verses: (n: number) => (n === 1 ? 'פסוק אחד' : n === 2 ? 'שני פסוקים' : `${n.toLocaleString('he-IL')} פסוקים`),
    keys: '↑ ↓ לתזוזה · Enter לפתיחה · Esc לסגירה',
    close: 'סגירה',
    keysInline: '↑ ↓ לתזוזה · Enter לפתיחה · Esc לניקוי',
    pinned: 'עמודים נעוצים',
    recentPassages: 'קטעים אחרונים',
    recentPages: 'עמודים אחרונים',
    books: 'ספרים',
    inReader: 'בקורא',
  },
  pageIndex: {
    title: 'כל העמודים',
    lede: 'כל עמודי האתר לפי התפריט, ומה כל אחד מראה. סמנו עמוד בכוכב כדי לנעוץ אותו: העמודים הנעוצים נמצאים בתפריט „נעוצים” שבסרגל העליון ובראש החלון „מעבר אל…” (Ctrl+K).',
    filter: 'סינון',
    filterPlaceholder: 'שם, או מילה מן התיאור',
    count: (n: number) => countHe(n, 'עמוד אחד', 'שני עמודים', 'עמודים'),
    matching: (n: number, of: number) => `${numHe(n)} מתוך ${numHe(of)} עמודים`,
    none: (q: string) => `אין עמוד שמתאים ל„${q}”.`,
    clear: 'הצגת הכול',
    top: 'בסרגל העליון',
  },
  picker: {
    lookingUp: 'מחפש…',
    notRef: (q: string) => `לא הפניה: ${q}`,
    unreachable: 'אין גישה ל־API',
    booksFailed: 'לא ניתן לטעון את הספרים',
    unitsFailed: 'לא ניתן לטעון את היחידות',
    unitType: (label: string) => `${label}: סוג יחידה`,
    book: (label: string) => `${label}: ספר`,
    chapter: (label: string) => `${label}: פרק`,
    unit: (label: string) => `${label}: יחידה`,
    reference: (label: string) => `${label}: הפניה`,
    bookPlaceholder: 'ספר…',
    refPlaceholder: 'בראשית א · Gen 1:1',
    suggestions: (label: string) => `${label}: קטעים וספרים מתאימים`,
    bookTag: 'ספר',
    go: 'מעבר',
  },

  filter: {
    onlyTouching: 'רק אלה הנוגעים ב',
    showAll: 'הצגת הכול',
    significance: 'מובהקות',
    q: (max: string) => `q ≤ ${max}`,
    qTitle: 'רק מה שעומד אחרי תיקון למספר המבחנים שנעשו (q של בנימיני–הוכברג, 0.05 לכל היותר)',
    qLooseTitle: 'גם המועמדים: סף רופף יותר, וביניהם יותר ממצאים מקריים',
    all: 'הכול',
    allTitle: 'כל מה שנמצא, יהיה ה־q שלו אשר יהיה',
  },

  csv: { page: 'ייצוא העמוד (CSV)', all: 'ייצוא הכול (CSV)', table: 'ייצוא הטבלה (CSV)', region: 'טבלה' },
  out: {
    print: 'הדפסה',
    printTitle: 'הדפסת העמוד, או שמירתו כ־PDF מחלון ההדפסה',
    svg: 'שמירה כ־SVG',
    mapTitle: 'שמירת המפה כפי שהיא מצוירת, כקובץ SVG להדפסה או לעריכה',
  },

  keypad: { label: 'מקלדת עברית', space: 'רווח', backspace: 'מחיקה' },

  cards: {
    phraseScore: 'ציון היישור: ערכים תואמים במשקל idf, פחות קנסות על פערים ואי־התאמות',
    lemmas: (n: number) => `${n} ערכים`,
    recursTitle: 'פסוקים החולקים בדיוק את רצף הערכים הזה',
    recurs: (n: number) => `חוזר ב־${n} פסוקים`,
    qTitle: 'השיעור הצפוי של שרשראות מקריות מבין השרשראות החזקות לפחות כמו זו (סדר הפסוקים מעורבב בתוך הפרקים)',
    chainScore: 'ציון השרשרת: משקלי הזוגות פחות עלויות הפערים',
    seqVerses: (n: number, direction?: string) =>
      `${n} פסוקים ${direction === 'reverse' ? 'בסדר הפוך' : direction === 'mixed' ? 'בסדר אחר' : 'באותו סדר'}`,
    goldTitle: 'זוגות פסוקים מיושרים שספריא כבר מקשרת',
    notLinked: 'אין קישור בספריא',
    linksOf: (gold: number, n: number) => `ספריא מקשרת ${gold}/${n}`,
    sideBySide: 'זה לצד זה',
    wordplayKinds: {
      substitution: 'אות אחת הוחלפה',
      metathesis: 'אותיות התחלפו',
      extension: 'אות אחת נוספה',
    },
    adjacent: 'סמוכות',
    apart: (gap: number) => `במרחק ${gap} מילים`,
    wordplayScore: 'הנדירות הממוצעת (idf) של שתי המילים, פחות המרחק',
  },

  books: {
    title: 'עיון',
    lede: 'בחרו ספר, ואחר כך פרק, פרשה או פיסקה. כל יחידה מציגה את היחידות הדומות לה ביותר בניסוח, במשמעות או בשניהם.',
    findings: 'מה מצאו הניתוחים: הטענות שכל אחד בדק, ואילו מהן עומדות במבחן',
    allPages: 'כל העמודים: כל דרכי ההתבוננות בטקסט, לפי התפריט',
    resume: 'המשיכו מכאן',
    booksTitle: 'הספרים',
    notebookAll: 'המחברת כולה',
  },

  unit: {
    halvesTitle: 'חלוקת כל פסוק בהפסקים העיקריים (אתנחתא; עולה ויורד בתהלים, משלי ואיוב)',
    halves: 'צלעות הפסוק (טעמים)',
    clausesTitle: 'חלוקה גם בהפסקים החלשים (זקף, סגולתא, טפחא; רביע וצינור בשירה)',
    clauses: 'חלוקה עדינה יותר',
    loadingHalves: 'טוען את צלעות הפסוקים…',
    theHalves: 'צלעות הפסוקים',
    parallelHalves: '∥ מסמן פסוקים שצלעותיהם מקבילות כבשירה',
    shareOf: (share: number, type: string) => ` · ${Math.round(share * 100)}% ${unitTypesThis[type] ?? type}`,
    source: 'טקסט המקור',
    names: 'שמות: ',
    namesLabel: 'אנשים ומקומות',
    theNames: 'השמות ביחידה',
    nameTitle: (here: number | null, all: number) => `${here} כאן, ${all} בסך הכול`,
    network: (rank: number, of: number, type: string, partners: number, cross: number) =>
      `רשת ההדים: במקום ה־${rank} בהדים מבין ${of} ${unitTypesPlural[type] ?? type} · ${partners} הדים, ${Math.round(cross * 100)}% לספרים אחרים · `,
    community: (n: number) => `קהילה בת ${n}`,
    structure: 'מבנה: מסגרת, כיאזם, מילים מנחות',
    similar: 'יחידות דומות',
    onThisPage: 'בעמוד הזה',
    sectionText: 'הטקסט',
    showInText: 'להציג בטקסט:',
    reset: 'איפוס',
    resetTitle: 'חזרה לרשימה כפי שהיא נפתחת: משולב, עשרת הראשונים, הסינונים הרגילים',
    similarOf: (type: string) => similarOf[type] ?? `${type} דומים`,
    keys: 'מקשים:',
    keysNext: 'התוצאה הבאה / הקודמת',
    keysMarked: ' (מילותיה מסומנות)',
    noResults: 'לא נותרו תוצאות אחרי הסינון.',
    sharedPhrases: 'צירופים משותפים',
    theSharedPhrases: 'הצירופים המשותפים',
    phrasesLede: 'פסוקים החולקים עם הפסוק הזה רצף מיושר של ערכים (למילים נדירות משקל רב יותר)',
    strongestShown: (n: number) => `; מוצגים ${n} החזקים ביותר`,
    wordplay: 'משחקי לשון',
    theWordplay: 'משחקי הלשון',
    wordplayLede: 'מילים בעלות צליל דומה הסמוכות זו לזו, הנדירות תחילה.',
    allHere: (n: number) => `כל ה־${n} כאן`,
    inWordplay: 'ברשימת משחקי הלשון',
    runs: 'מקביל ל־',
    runsLabel: 'רצפים מקבילים',
    theSequences: 'הרצפים המקבילים',
    runsLede: (q: number) => `קטעים ההולכים בעקבות הקטע הזה פסוק אחר פסוק באותו סדר (q ≤ ${q}).`,
    inSequences: 'ברשימת הרצפים',
    acrostic: 'אקרוסטיכון',
    acrosticLetters: (n: number, first: string, last: string) => `: ${n} אותיות לפי סדר הא״ב, ${first}–${last}`,
    skipped: (n: number) => ` (${n} חסרות)`,
    peAyin: ', פ לפני ע',
    markLetters: 'סימון האותיות',
    allAcrostics: 'כל האקרוסטיכונים',
    nextVerseTitle: (p: string) => `מקביל לפסוק הבא (בית אחד על פני שני פסוקים): p = ${p}`,
    halvesTip: (p: string, cos: string, shared: number | null, shape: string, balance: string) =>
      `צלעות מקבילות: p = ${p} · משמעות ${cos} · ערכים משותפים ${shared} · דקדוק ${shape} · איזון ${balance}`,
    previous: '→ הקודם',
    next: 'הבא ←',
  },

  search: {
    title: 'חיפוש',
    book: 'ספר',
    allBooks: 'כל הספרים',
    hint: 'קלט מנוקד או לא מנוקד; ההתאמה המילולית מסירה תחיליות (ו ה ב כ ל מ ש).',
    encoderFailed: (err: string) => `טעינת המקודד הסמנטי בשרת נכשלה (${err}); זמין רק חיפוש מילולי.`,
    searchLexically: 'חיפוש מילולי',
    encoderLoading: (mode: string) =>
      `המקודד הסמנטי עדיין נטען בשרת; חיפוש ${mode} יענה ברגע שיהיה מוכן (החיפוש המילולי כבר עובד).`,
    reference: 'הפניה:',
    notRef: 'לא הפניה; חיפוש חופשי דורש אותיות עבריות.',
    waiting: 'ממתין למקודד הסמנטי…',
    searching: 'מחפש…',
    normalized: 'מנורמל:',
    terms: 'מונחים מילוליים:',
    noMatches: 'אין פסוק שיש בו אחת מן המילים האלה.',
    found: (n: number, of: number) => (of === 1 ? 'המילה נמצאה' : n === of ? `כל ${of} המילים` : `${n} מתוך ${of} מילים`),
    notFound: (word: string) => `המילה „${word}” אינה נמצאת באף פסוק.`,
    didYouMean: 'קרובות לה:',
    inVerses: (n: number) => countHe(n, 'פסוק אחד', 'שני פסוקים', 'פסוקים'),
    examplesLead: 'לדוגמה:',
    examples: [
      { q: 'וכתתו חרבותם לאתים', note: 'צירוף, בכל כתיב' },
      { q: 'שמש ירח כוכבים', note: 'הפסוקים שיש בהם הכי הרבה מן המילים באים ראשונים' },
      { q: 'תהילים כג', note: 'הפניה: מובילה אל הקטע' },
    ],
    nearRef: 'כדי להגיע לקטע כתבו ספר ופרק: תהילים כג, בראשית א א או Gen 1:1.',
    placeholder: 'חיפוש בתנ״ך… או הפניה: בראשית א א',
    inputLabel: 'טקסט עברי לחיפוש או הפניה',
    submit: 'חיפוש',
    hideKeyboard: 'הסתרת המקלדת',
    showKeyboard: 'מקלדת עברית',
  },

  compare: {
    title: 'השוואה',
    lede: 'כל פסוק מוצמד לפסוק הדומה לו ביותר ביחידה האחרת (קוסינוס של השיכונים הסמנטיים). העבירו את העכבר מעל פסוק כדי לראות את בן זוגו ואת המילים המשותפות.',
    swap: 'החלפת A ו־B',
    choose: 'בחרו שתי יחידות, או השתמשו ב„השוואה” בכל תוצאה.',
    bmaHint: '½ (ממוצע הקוסינוס הטוב ביותר A→B + ממוצע הקוסינוס הטוב ביותר B→A)',
    lowHigh: 'נמוך ← גבוה',
    cosine: 'קוסינוס',
    changes: 'שינויים מ־A ל־B',
    meaning: 'קשורות במשמעות',
    alignLinks: 'מילים קשורות',
    aligning: 'קושרים את המילים…',
    alignNone: (min: number) => `אין שתי מילים שכל אחת היא ההתאמה הטובה ביותר של השנייה בקוסינוס ${min} ומעלה.`,
    alignLoading: 'המקודד עדיין נטען; נסו שוב בעוד רגע.',
    alignFailed: 'לא ניתן לקשור את המילים.',
    alignTitle: (cos: number, same: boolean) => `קוסינוס ${cos.toFixed(3)}${same ? ', אותה מילה' : ', קשר של משמעות'}`,
    alignNote: 'כל מילה היא ההתאמה הטובה ביותר של השנייה בקריאת המקודד את שני הפסוקים; כחול: קשר של משמעות בין מילים שונות, צהוב: אותה מילה.',
    unitSide: (side: string) => `יחידה ${side}`,
    bestIn: (label: string) => `ההתאמה הטובה ביותר ב${label}`,
  },

  concordance: {
    none: 'אין כאן פסוקים.',
    occurrences: (words: number, verses: number, books: number) =>
      `${num(words)} מופעים ב־${num(verses)} פסוקים, ${books} ספרים.`,
    byBook: 'לפי ספר',
    allBooks: 'הצגת כל הספרים',
    onlyBook: 'רק הספר הזה',
    verses: 'פסוקים',
    versesIn: (book: string) => `פסוקים ב${book}`,
  },
  par: parHe,
  pat: patHe,
  dom: domHe,
  sen: senHe,
  dat: datHe,
  lab: labHe,
  syn: synHe,
  bor: borHe,
  dos: dosHe,
  div: divHe,
  kq: kqHe,
  cit: citHe,
  mir: mirHe,
  met: metHe,
  root: rootHe,
  reader: readerHe,
  ref: refHe,
  psa: psaHe,
  pent: pentHe,
  dlg: dlgHe,
  fm: fmHe,
  gm: gmHe,
  gl: glHe,
  els: elsHe,
  cph: cphHe,
  msr: msrHe,
  pl: plHe,
  geo: geoHe,
  pls: plsHe,
  pa: paHe,
  plk: plkHe,
  gt: gtHe,
  qry: qryHe,
  dv: dvHe,
  ety: etyHe,
  brk: brkHe,
  rt: rtHe,
  hf: hfHe,
  ch: chHe,
  fw: fwHe,
  bn: bnHe,
  sm: smHe,
  vc: vcHe,
  spl: splHe,
  tm: tmHe,
  rc: rcHe,
  sf: sfHe,
  prc: prcHe,
  nbh: nbhHe,
  theo: theoHe,
  ml: mlHe,
  proph: prophHe,
  laws: lawsHe,
  cc: ccHe,
  wt: wtHe,
  gloss: glossHe,
  fr: frHe,
  hd: hdHe,
  tr: trHe,
  wk: wkHe,
  wb: wbHe,
  nb: nbHe,
  echo: echoHe,
  find: findHe,
  ov: ovHe,
}
