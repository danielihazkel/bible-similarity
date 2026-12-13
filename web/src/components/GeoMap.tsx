import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BasemapResponse } from '../api/types'
import { useT } from '../context/localeContext'
import { type Bounds, type GeoPoint, panBounds, projectX, projectY, ringsPath, viewBox, zoomBounds, zoomBoundsAt } from '../lib/geo'
import { COARSE, TARGET, useMedia } from '../lib/media'
import { usePanZoom } from '../lib/panZoom'
import { downloadSvg, standaloneSvg } from '../lib/svgExport'
import '../i18n/pages/places'
import '../styles/components/GeoMap.css'

interface Props {
  basemap: BasemapResponse | undefined
  points: GeoPoint[]
  bounds: Bounds
  /** Pan and zoom: called with the new bounds; without it the map is fixed. */
  onBounds?: (b: Bounds) => void
  selected?: number
  onSelect: (placeId: number) => void
  label: string
  /** Names written beside the most named points. */
  labels?: number
  aspect?: number
  /** Lines under the points, as [lon, lat] (a list's path). */
  paths?: { key: string; className: string; coords: [number, number][] }[]
  /** A point's fill in place of its kind's colour (a district's). */
  fillOf?: (p: GeoPoint) => string | undefined
  /** The name written beside a point (default: its Hebrew name). */
  labelOf?: (p: GeoPoint) => string
  /** A point's tooltip and caption (default: its name and verses). */
  titleOf?: (p: GeoPoint) => string
  /** The saved drawing's file name, without ".svg". */
  file?: string
}

const R_MIN = 3 // point radius in CSS pixels: R_MIN + R_LOG × log2(1 + verses), at most R_MAX
const R_LOG = 1
const R_MAX = 13
const FONT = 12
const CHAR = 0.62 // a Hebrew letter's width, in font sizes (for keeping labels apart)
const ZOOM = 1.6

/**
 * The places on an SVG map of the region (§16.57): Natural Earth's land, lakes and rivers under
 * points sized by how often each place is named and coloured by its kind. Drag to pan; pinch,
 * Ctrl + wheel or the buttons (or + / −) to zoom; with keyboard focus, ←/→ step through the places, most named first,
 * and Enter opens the current one.
 */
const hebrewName = (p: GeoPoint) => p.he

export function GeoMap({ basemap, points, bounds, onBounds, selected, onSelect, label, labels = 0, aspect = 0.85, paths = [], fillOf, labelOf = hebrewName, titleOf, file = 'map' }: Props) {
  const m = useT()
  const t = m.geo
  const title = titleOf ?? ((p: GeoPoint) => t.pointTitle(p.he, p.n))
  const ref = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(640)
  const [cur, setCur] = useState<number>()
  // the bounds as of the last gesture step: steps may come faster than renders
  const live = useRef(bounds)
  useEffect(() => {
    live.current = bounds
  }, [bounds])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => e.contentRect.width && setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const vb = viewBox(bounds, aspect)
  const k = vb.w / width // map units per CSS pixel
  const coarse = useMedia(COARSE)
  const land = useMemo(() => (basemap?.shapes ?? []).filter((s) => s.layer === 'land').map((s) => ringsPath(s.rings, true)), [basemap])
  const lakes = useMemo(() => (basemap?.shapes ?? []).filter((s) => s.layer === 'lakes').map((s) => ringsPath(s.rings, true)), [basemap])
  const rivers = useMemo(() => (basemap?.shapes ?? []).filter((s) => s.layer === 'rivers').map((s) => ringsPath(s.rings, false)), [basemap])
  // most named first: drawn first (the small on top), stepped through first
  const order = useMemo(() => [...points].sort((a, b) => b.n - a.n || a.place_id - b.place_id), [points])
  // a fixed scale, so a point's size means the same in a chapter as in the whole Bible
  const radius = useCallback((p: GeoPoint) => Math.min(R_MAX, R_MIN + R_LOG * Math.log2(1 + p.n)) * k, [k])
  const current = cur === undefined ? undefined : order[cur]
  // names beside the most named places in view (and the one selected), none over another; placed
  // again only when the view, the points or the selection change (not on a key step)
  const named = useMemo(() => {
    const out = new Set<number>()
    if (!labels) return out
    const boxes: [number, number, number, number][] = []
    const inView = (p: GeoPoint) => {
      const x = projectX(p.lon)
      const y = projectY(p.lat)
      return x >= vb.x && x <= vb.x + vb.w && y >= vb.y && y <= vb.y + vb.h
    }
    const sel = order.find((p) => p.place_id === selected)
    for (const p of sel ? [sel, ...order.filter((q) => q !== sel)] : order) {
      if (out.size >= labels + (sel ? 1 : 0)) break
      if (!inView(p)) continue
      const x0 = projectX(p.lon) + radius(p) + 2 * k
      const box: [number, number, number, number] = [x0, projectY(p.lat) - 0.6 * FONT * k, x0 + labelOf(p).length * CHAR * FONT * k, projectY(p.lat) + 0.6 * FONT * k]
      if (boxes.some((b) => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) continue
      boxes.push(box)
      out.add(p.place_id)
    }
    return out
  }, [order, selected, labels, vb.x, vb.y, vb.w, vb.h, k, radius, labelOf])

  const zoom = (f: number) => onBounds?.(zoomBounds(bounds, f))
  const onKey = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (step !== undefined && order.length) {
      e.preventDefault()
      setCur((c) => (c === undefined ? 0 : (c + step + order.length) % order.length))
    } else if (e.key === 'Enter' && current) onSelect(current.place_id)
    else if ((e.key === '+' || e.key === '=') && onBounds) zoom(ZOOM)
    else if (e.key === '-' && onBounds) zoom(1 / ZOOM)
  }
  const step = (f: (b: Bounds, v: ReturnType<typeof viewBox>, k: number) => Bounds) => {
    const v = viewBox(live.current, aspect)
    live.current = f(live.current, v, v.w / width)
    onBounds?.(live.current)
  }
  const { handlers, dragged } = usePanZoom(
    ref,
    onBounds
      ? {
          onPan: (dx, dy) => step((b, _, k) => panBounds(b, (-dx * k) / projectX(1), dy * k)),
          onZoom: (f, x, y) => step((b, v, k) => zoomBoundsAt(b, f, (v.x + x * k) / projectX(1), -(v.y + y * k))),
        }
      : {},
  )
  const pick = (p: GeoPoint) => {
    if (dragged()) return
    onSelect(p.place_id)
  }

  return (
    // left to right in either interface language: east is to the right
    <figure className="geo-map" dir="ltr">
      <svg
        ref={ref}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        style={{ aspectRatio: `${aspect}` }}
        role="img"
        aria-label={t.keys(label)}
        tabIndex={0}
        onKeyDown={onKey}
        {...(onBounds ? handlers : {})}
        className={onBounds ? 'pannable' : undefined}
      >
        <rect className="geo-sea" x={vb.x} y={vb.y} width={vb.w} height={vb.h} />
        {land.map((d, i) => (
          <path key={`l${i}`} className="geo-land" d={d} fillRule="evenodd" />
        ))}
        {lakes.map((d, i) => (
          <path key={`k${i}`} className="geo-lake" d={d} fillRule="evenodd" />
        ))}
        {rivers.map((d, i) => (
          <path key={`r${i}`} className="geo-river" d={d} vectorEffect="non-scaling-stroke" />
        ))}
        {paths.map((l) => (
          <path key={l.key} className={l.className} d={ringsPath([l.coords], false)} vectorEffect="non-scaling-stroke" />
        ))}
        {/* under a finger: room around each dot that counts as it, under the dots themselves */}
        {coarse &&
          order.map((p) => (
            <circle key={`h${p.place_id}`} className="geo-hit" cx={projectX(p.lon)} cy={projectY(p.lat)} r={Math.max(radius(p), (TARGET / 2) * k)} onClick={() => pick(p)}>
              <title>{title(p)}</title>
            </circle>
          ))}
        {order.map((p) => (
          <circle
            key={p.place_id}
            className={`geo-pt kind-${p.kind ?? 'none'}${p.place_id === selected ? ' selected' : ''}${p === current ? ' current' : ''}`}
            cx={projectX(p.lon)}
            cy={projectY(p.lat)}
            r={radius(p)}
            style={fillOf ? { fill: fillOf(p) } : undefined}
            vectorEffect="non-scaling-stroke"
            onClick={() => pick(p)}
          >
            <title>{title(p)}</title>
          </circle>
        ))}
        {order
          .filter((p) => named.has(p.place_id))
          .map((p) => (
            <text key={`t${p.place_id}`} className="geo-label" x={projectX(p.lon) + radius(p) + 2 * k} y={projectY(p.lat) + 0.35 * FONT * k} fontSize={FONT * k} lang="he">
              {labelOf(p)}
            </text>
          ))}
      </svg>
      {onBounds && (
        <div className="geo-zoom" role="group" aria-label={t.zoom}>
          <button type="button" onClick={() => zoom(ZOOM)} aria-label={t.zoomIn}>
            +
          </button>
          <button type="button" onClick={() => zoom(1 / ZOOM)} aria-label={t.zoomOut}>
            −
          </button>
        </div>
      )}
      <p className="geo-save small">
        <button type="button" className="linkish" title={m.out.mapTitle} onClick={() => ref.current && downloadSvg(`${file}.svg`, standaloneSvg(ref.current, label))}>
          {m.out.svg}
        </button>
      </p>
      <figcaption className="muted small" aria-live="polite" dir="auto">
        {current ? title(current) : t.idle}
      </figcaption>
    </figure>
  )
}
