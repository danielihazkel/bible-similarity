import { Link } from 'react-router'
import { Clip } from '../components/Clip'
import { JumpField } from '../components/JumpBox'
import { useLocale, useT } from '../context/localeContext'
import type { ClipName } from '../lib/clips'
import { ALL_PAGES, BROWSE, NAV_PAGE, navText } from '../lib/nav'
import { compareLink, readLink, unitLink } from '../lib/links'
import { useRecent } from '../lib/recent'
import '../i18n/pages/front'
import '../styles/pages/FrontPage.css'

const PASSAGES_SHOWN = 3
// Psalms 14:2 and 53:3: one verse but for its first word
const PAIR = [
  { en: 'Psalms 14:2', he: 'תהילים יד:ב', name: 'יְהֹוָה' },
  { en: 'Psalms 53:3', he: 'תהילים נג:ג', name: 'אֱלֹהִים' },
]
const SHARED = 'מִשָּׁמַיִם הִשְׁקִיף עַל־בְּנֵי־אָדָם לִרְאוֹת הֲיֵשׁ מַשְׂכִּיל דֹּרֵשׁ אֶת־אֱלֹהִים'

/** The features with a clip, each with the page its clip shows. */
const features = (): { name: ClipName; to: string }[] => [
  { name: 'similar', to: unitLink('c:26:14') },
  { name: 'compare', to: compareLink('c:26:14', 'c:26:53') },
  { name: 'layers', to: readLink('c:26:29', '?layers=leitworte%2Cdivine') },
  { name: 'tree', to: '/genealogy' },
  { name: 'map', to: '/places' },
]
const MORE = ['findings', 'search', 'week', 'acrostics', 'chronology', 'gematria'] as const

/** The front page (`/`, D173): what the site is, how four of its features are used (a clip of each,
 * `components/Clip.tsx`) and the way in. The reader's own start page is `/browse`. */
export function FrontPage() {
  const m = useT()
  const t = m.fr
  const arrow = m.locale === 'he' ? '←' : '→'
  return (
    <div className="page front-page">
      <section className="front-hero">
        <div className="front-intro">
          <h1>{t.title}</h1>
          <p className="front-lede">{t.lede}</p>
          <JumpField inline />
          <p className="front-ways">
            <Link to={BROWSE} className="front-start">
              {t.start}
            </Link>
            <Link to="/tours">
              {t.tour} {arrow}
            </Link>
          </p>
          <p className="front-facts muted small">{t.facts}</p>
        </div>
        <VersePair />
      </section>
      <Continue />
      <section aria-labelledby="front-features">
        <h2 id="front-features" className="front-heading">
          {t.featuresTitle}
        </h2>
        {features().map((f) => (
          <Feature key={f.name} {...f} />
        ))}
      </section>
      <section aria-labelledby="front-more">
        <h2 id="front-more" className="front-heading">
          {t.moreTitle}
        </h2>
        <ul className="front-more">
          {MORE.map((k) => (
            <li key={k}>
              <Link to={NAV_PAGE.get(`/${k}`)!.to}>{navText(m, k).label}</Link>
              <span className="muted">{t.more[k]}</span>
            </li>
          ))}
        </ul>
        <p>
          <Link to={ALL_PAGES}>
            {t.allPages} {arrow}
          </Link>
        </p>
      </section>
    </div>
  )
}

/** What the site is about, in one verse: the same in two psalms but for the name of God. */
function VersePair() {
  const { m, locale } = useLocale()
  const t = m.fr
  return (
    <figure className="front-pair">
      <figcaption className="front-pair-title">{t.pairTitle}</figcaption>
      {PAIR.map((v) => (
        <blockquote key={v.en}>
          <cite className="muted small">{locale === 'he' ? v.he : v.en}</cite>
          <p className="he" dir="rtl" lang="he">
            <mark>{v.name}</mark> {SHARED}
          </p>
        </blockquote>
      ))}
      <p className="front-pair-note">
        {t.pairNote} <Link to={compareLink('c:26:14', 'c:26:53')}>{t.pairLink}</Link>
      </p>
    </figure>
  )
}

/** The passages opened last, in a line (a viewer who has read here before). */
function Continue() {
  const { m, locale } = useLocale()
  const t = m.fr
  const passages = useRecent().passages.slice(0, PASSAGES_SHOWN)
  if (passages.length === 0) return null
  return (
    <nav className="front-continue" aria-label={t.resume}>
      <span className="front-continue-title">{t.resume}</span>
      {passages.map((p) => (
        <Link key={p.to} to={p.to} className="front-passage">
          {locale === 'he' ? p.he : p.en}
        </Link>
      ))}
      <Link to={BROWSE} className="small">
        {t.resumeAll}
      </Link>
    </nav>
  )
}

/** One feature: what it does, its clip with the steps, and the page itself. */
function Feature({ name, to }: { name: ClipName; to: string }) {
  const m = useT()
  const t = m.fr
  const f = t.features[name]
  return (
    <article className="front-feature">
      <h3>{f.title}</h3>
      <p>{f.text}</p>
      <Clip name={name} title={f.title} steps={f.steps} />
      <p className="front-try">
        <Link to={to} aria-label={`${t.tryIt}: ${f.title}`}>
          {t.tryIt} {m.locale === 'he' ? '←' : '→'}
        </Link>
      </p>
    </article>
  )
}
