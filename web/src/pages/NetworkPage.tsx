import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useBooks, useCommunity, useNetwork, useUnitNetwork } from '../api/hooks'
import type { Book, CommunityResponse, NetworkCommunity, NetworkNode, UnitType } from '../api/types'
import { Segmented } from '../components/Controls'
import { ErrorBox, Loading } from '../components/Status'
import { useLocale, useT } from '../context/localeContext'
import { unitLink } from '../lib/links'
import { COARSE, TARGET, useDrawingScale, useMedia } from '../lib/media'
import { usePanZoom } from '../lib/panZoom'
import { bookName, unitLabel } from '../lib/names'
import { useOpenSections, useQueryParams } from '../lib/urlState'
import { DirectionsView } from './DirectionsView'
import { TableCsv } from '../components/TableCsv'
import { SECTIONS, sectionColour, sectionIndex } from '../lib/palette'
import '../i18n/pages/echoes'
import '../i18n/pages/overview'
import '../styles/pages/NetworkPage.css'

const TYPES: UnitType[] = ['chapter', 'pericope']
const sectionName = (names: Record<string, string>, s: string | undefined) => (s === undefined ? undefined : (names[s] ?? s))
const W = 960
const H = 620
const PAD = 28
const ZOOM = 1.4
const LABEL = 13 // a label's size in CSS pixels (--fs-chart)

/** Passages as a network of echoes: communities that echo each other, the most echoed passages, and
 * (`?view=directions`) who echoes whom across books. */
export function NetworkPage() {
  const m = useT()
  const [params, update] = useQueryParams()
  const view = params.get('view') === 'directions' ? 'directions' : 'communities'
  return (
    <div className="page network-page">
      <h1>{m.ov.network.title}</h1>
      <Segmented
        label={m.echo.viewLabel}
        value={view}
        options={[
          { value: 'communities', label: m.echo.views.communities },
          { value: 'directions', label: m.echo.views.directions },
        ]}
        onChange={(v) => update({ view: v === 'directions' ? 'directions' : null, unit: null, page: null }, false)}
      />
      {view === 'directions' ? <DirectionsView /> : <Communities />}
    </div>
  )
}

function Communities() {
  const m = useT()
  const [params, update] = useQueryParams()
  const raw = params.get('type') as UnitType | null
  const unitType = raw && TYPES.includes(raw) ? raw : 'chapter'
  const focusUnit = params.get('unit') ?? undefined
  const focus = useUnitNetwork(focusUnit)
  const cParam = params.get('c')
  const net = useNetwork(unitType)
  const books = useBooks()
  const community =
    cParam !== null && cParam !== '' && Number.isInteger(Number(cParam))
      ? Number(cParam)
      : focus.data && focus.data.node.unit.unit_type === unitType
        ? focus.data.node.community
        : 0
  const detail = useCommunity(unitType, net.data ? community : undefined)
  const bookOf = useMemo(() => new Map((books.data ?? []).map((b) => [b.book_id, b])), [books.data])

  return (
    <>
      <p className="lede">
        {m.ov.network.ledeLinked(unitType)}
        <em>{m.ov.network.communities}</em>
        {m.ov.network.ledeCommunities}
        <em>{m.ov.network.central}</em>
        {m.ov.network.ledeCentral}
      </p>
      <div className="toolbar">
        <Segmented
          label={m.units.unitType}
          value={unitType}
          onChange={(t) => update({ type: t === 'chapter' ? null : t, c: null, unit: null })}
          options={TYPES.map((t) => ({ value: t, label: m.units.type(t) }))}
        />
      </div>
      {net.isPending ? (
        <Loading />
      ) : net.error ? (
        <ErrorBox error={net.error} />
      ) : (
        <>
          <div className="network-grid">
            <section aria-label={m.ov.network.communities}>
              <h2>{m.ov.network.nCommunities(net.data.communities.length)}</h2>
              <ul className="community-list">
                {net.data.communities.map((c) => (
                  <li key={c.community}>
                    <button
                      type="button"
                      aria-pressed={c.community === community}
                      className={c.community === community ? 'on' : undefined}
                      onClick={() => update({ c: String(c.community) }, false)}
                    >
                      <CommunityLabel c={c} bookOf={bookOf} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label={m.ov.network.graph}>
              {detail.isPending ? (
                <Loading />
              ) : detail.error ? (
                <ErrorBox error={detail.error} />
              ) : (
                <CommunityGraph data={detail.data} bookOf={bookOf} focus={focusUnit} />
              )}
            </section>
          </div>
          <section aria-label={m.ov.network.mostEchoedLabel}>
            <h2>{m.ov.network.mostEchoed(unitType)}</h2>
            <NodeTable nodes={net.data.central} bookOf={bookOf} label={m.ov.network.mostEchoedLabel} onCommunity={(k) => update({ c: String(k) }, false)} />
          </section>
        </>
      )}
    </>
  )
}

function CommunityLabel({ c, bookOf }: { c: NetworkCommunity; bookOf: Map<number, Book> }) {
  const { m, locale } = useLocale()
  const name = (id: number) => {
    const b = bookOf.get(id)
    return b ? bookName(b, locale) : id
  }
  return (
    <>
      <span className="community-size">{c.size}</span>
      <span className="community-text">
        <span className="he" dir="rtl" lang="he">
          {c.lemmas.map((l) => l.he_lemma).join(' · ')}
        </span>
        <span className="muted small">
          {c.books
            .slice(0, 3)
            .map((b) => `${name(b.book_id)} ${b.n_verses}`)
            .join(', ')}
          {c.books.length > 3 && m.ov.network.moreBooks(c.books.length - 3)}
        </span>
      </span>
    </>
  )
}

function CommunityGraph({ data, bookOf, focus }: { data: CommunityResponse; bookOf: Map<number, Book>; focus?: string }) {
  const openProps = useOpenSections()
  const { m, locale } = useLocale()
  const { nodes, edges } = data
  const at = new Map(nodes.map((n) => [n.unit.unit_id, n]))
  const maxRank = Math.max(...nodes.map((n) => n.pagerank))
  const px = (n: NetworkNode) => PAD + n.x * (W - 2 * PAD)
  const py = (n: NetworkNode) => PAD + n.y * (H - 2 * PAD)
  const radius = (n: NetworkNode) => 3 + 9 * Math.sqrt(n.pagerank / maxRank)
  const colour = (n: NetworkNode) => sectionColour(sectionIndex(bookOf.get(n.unit.book_id)?.section))
  const labelled = new Set(
    [...nodes]
      .sort((a, b) => b.pagerank - a.pagerank)
      .slice(0, 12)
      .map((n) => n.unit.unit_id),
  )
  if (focus) labelled.add(focus)
  // drag to move, pinch or Ctrl + wheel to zoom, as the neighbourhood graph: on a phone the
  // drawing is a third of its size, and a label is read only from close by (M182)
  const ref = useRef<SVGSVGElement>(null)
  const [view, setView] = useState({ x: 0, y: 0, s: 1 })
  const k = useDrawingScale(ref, W)
  const coarse = useMedia(COARSE)
  const unit = () => W / (ref.current?.getBoundingClientRect().width || W)
  const zoomAt = (f: number, cx: number, cy: number) =>
    setView((v) => {
      const s = Math.min(8, Math.max(0.5, v.s * f))
      const g = s / v.s
      return { s, x: cx - (cx - v.x) * g, y: cy - (cy - v.y) * g }
    })
  const { handlers, dragged } = usePanZoom(ref, {
    onPan: (dx, dy) => setView((v) => ({ ...v, x: v.x + dx * unit(), y: v.y + dy * unit() })),
    onZoom: (f, x, y) => zoomAt(f, x * unit(), y * unit()),
  })
  // a circle and a label keep their size on screen: by the drawing's scale, and less than the zoom
  const size = k / Math.sqrt(view.s)
  return (
    <>
      <h2>{m.ov.network.communityOf(data.community.size, data.unit_type)}</h2>
      <p className="muted small">{m.ov.network.legend}</p>
      <p className="section-legend small" aria-hidden="true">
        {SECTIONS.map((s, i) => (
          <span key={s}>
            <span className="swatch" style={{ background: sectionColour(i) }} /> {m.units.sections[s] ?? s}
          </span>
        ))}
      </p>
      <div className="toolbar network-tools">
        <button type="button" onClick={() => zoomAt(ZOOM, W / 2, H / 2)}>
          {m.ov.network.zoomIn}
        </button>
        <button type="button" onClick={() => zoomAt(1 / ZOOM, W / 2, H / 2)}>
          {m.ov.network.zoomOut}
        </button>
        <button type="button" onClick={() => setView({ x: 0, y: 0, s: 1 })}>
          {m.ov.network.zoomReset}
        </button>
      </div>
      <svg ref={ref} className="network-graph" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={m.ov.network.graphLabel} direction="ltr" {...handlers}>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
        <g className="edges" aria-hidden="true">
          {edges.map((e) => {
            const a = at.get(e.a)
            const b = at.get(e.b)
            if (!a || !b) return null
            return <line key={`${e.a}|${e.b}`} x1={px(a)} y1={py(a)} x2={px(b)} y2={py(b)} strokeOpacity={0.1 + 0.45 * e.weight} vectorEffect="non-scaling-stroke" />
          })}
        </g>
        {nodes.map((n) => {
          const on = n.unit.unit_id === focus
          const label = unitLabel(n.unit, locale)
          return (
            // a router Link inside <svg> renders an SVG <a>, keeping client-side navigation; out of the
            // tab order (hundreds of stops before the page goes on): the list below has every passage
            <Link
              key={n.unit.unit_id}
              to={unitLink(n.unit.unit_id)}
              tabIndex={-1}
              aria-label={m.ov.network.node(label, n.partners)}
              onClick={(e) => {
                if (dragged()) e.preventDefault()
              }}
            >
              <title>{m.ov.network.nodeTitle(label, n.partners, n.cross_book)}</title>
              {/* under a finger: room around the circle that counts as it */}
              {coarse && <circle cx={px(n)} cy={py(n)} r={Math.max(radius(n) * size, ((TARGET / 2) * k) / view.s)} className="node-hit" />}
              <circle
                cx={px(n)}
                cy={py(n)}
                r={(radius(n) + (on ? 3 : 0)) * size}
                style={{ fill: colour(n) }}
                className={on ? 'node focus' : 'node'}
                vectorEffect="non-scaling-stroke"
              />
              {labelled.has(n.unit.unit_id) && (
                <text
                  x={px(n) + (radius(n) + 3) * size}
                  y={py(n) + (4 * k) / view.s}
                  className="node-label"
                  style={{ fontSize: (LABEL * k) / view.s, strokeWidth: (3 * k) / view.s }}
                >
                  {label}
                </text>
              )}
            </Link>
          )
        })}
        </g>
      </svg>
      <details className="community-members" {...openProps('members')}>
        <summary>{m.ov.network.allPassages(nodes.length)}</summary>
        <NodeTable nodes={nodes} bookOf={bookOf} label={m.ov.network.allPassages(nodes.length)} name="network-community" />
      </details>
    </>
  )
}

function NodeTable({
  nodes,
  bookOf,
  label,
  name = 'network-central',
  onCommunity,
}: {
  nodes: NetworkNode[]
  bookOf: Map<number, Book>
  label: string
  name?: string
  onCommunity?: (k: number) => void
}) {
  const { m, locale } = useLocale()
  return (
    <TableCsv name={name} tabIndex={0} role="region" aria-label={label}>
      <table className="data-table tight">
        <thead>
          <tr>
            <th scope="col">{m.ov.network.passage}</th>
            <th scope="col" className="num">
              {m.ov.network.echoes}
            </th>
            <th scope="col" className="num" title={m.ov.network.otherBooksTitle}>
              {m.ov.network.otherBooks}
            </th>
            {onCommunity && <th scope="col">{m.ov.network.community}</th>}
          </tr>
        </thead>
        <tbody>
          {nodes.map((n) => (
            <tr key={n.unit.unit_id}>
              <th scope="row">
                <Link to={unitLink(n.unit.unit_id)}>{unitLabel(n.unit, locale)}</Link>
                {locale === 'en' && (
                  <>
                    {' '}
                    <span className="he-label" dir="rtl" lang="he">
                      {n.unit.label_he}
                    </span>
                  </>
                )}
                <span className="muted small"> {sectionName(m.units.sections, bookOf.get(n.unit.book_id)?.section)}</span>
              </th>
              <td className="num">{n.partners}</td>
              <td className="num">{Math.round(n.cross_book * 100)}%</td>
              {onCommunity && (
                <td>
                  <button type="button" className="linkish" onClick={() => onCommunity(n.community)}>
                    #{n.community + 1}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </TableCsv>
  )
}
