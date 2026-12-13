// The audit of the viewer on a touch phone (M182): every fixture route, English and Hebrew, on a
// 390 × 800 touch screen (`isMobile`, `hasTouch`: no hover, a coarse pointer).
//
//   uv run bsim fixture-serve --port 8778        (the built viewer: `npm run build` first)
//   node scripts/touch-audit.mjs <dir>           measures every route, writes <dir>/audit.json
//
// What is measured on each page as it loads:
// - overflow: the page scrolls sideways;
// - cut: something shown past a side edge that no sideways scroll reaches;
// - targets: axe's `target-size` (WCAG 2.5.8: 24 × 24 CSS px, or that much room around it),
//   each with its size; small: every control under 24px one way, whatever room it has (axe
//   passes a small target that stands alone), unless it is a link in a sentence, a word of the
//   scripture or a drawing's mark;
// - titles: text only a `title` attribute holds (a mouse's tooltip: a touch never shows it);
// - svgTitles: the same for a drawing's `<title>`;
// - inputs: a field whose font is under 16px (iOS zooms the page when it is focused);
// - tables: a table wider than the screen (it scrolls in its wrapper), and by how much;
// - bars: what stays fixed or stuck at the top, as a share of the screen's height.
// Every fault is named by the element's place (`parent child`, by class), so that one component
// counts once however many routes show it. The rules the fixes left (no sideways scroll, nothing
// cut off, the target size, the fields' size) are checked on every route by the fixture e2e's
// `touch` project (e2e/touch.ts); this script is the wider look, run by hand. Options: `--base=URL`, `--langs=en,he`,
// `--only=text`, `--shots` (a PNG per route, language and theme, `--themes=light,dark`),
// `--landscape` (800 × 390).
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import axe from '@axe-core/playwright'
import { launch, routes, slug } from './shots.mjs'

const AxeBuilder = axe.AxeBuilder ?? axe.default ?? axe
const WORKERS = 4
const MAX_H = 3200
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

const args = process.argv.slice(2)
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => [a.slice(2).split('=')[0], a.slice(2).split('=')[1] ?? '1']))
const [out] = args.filter((a) => !a.startsWith('--'))

/** A touch phone's browser context. */
export const phone = (browser, landscape = false) =>
  browser.newContext({
    viewport: landscape ? { width: 800, height: 390 } : { width: 390, height: 800 },
    isMobile: true,
    hasTouch: true,
    userAgent: UA,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })

/** Runs in the page: what the header lists, each fault with the element's place. */
export function measure(targets) {
  const vw = document.documentElement.clientWidth
  const vh = window.innerHeight
  const cls = (el) => (el.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean)
  const name = (el) => el.tagName.toLowerCase() + cls(el).slice(0, 2).map((c) => '.' + c).join('')
  const sig = (el) => {
    let p = el.parentElement
    while (p && !cls(p).length && p !== document.body) p = p.parentElement
    return (p && p !== document.body ? name(p) + ' ' : '') + name(el)
  }
  const shown = (el) => {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  const scrolls = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX
      if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true
    }
    return false
  }
  const text = (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  const res = { overflow: document.documentElement.scrollWidth - vw, cut: [], targets: [], small: [], titles: [], svgTitles: [], inputs: [], tables: [], bars: [] }

  // shown past a side edge, and no scroller to bring it in
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName !== 'svg') continue
    const own = el.tagName === 'svg' || el.tagName === 'IMG' || el.matches('button, input, select, a[href]') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own || !shown(el)) continue
    const r = el.getBoundingClientRect()
    if (r.right <= vw + 1 && r.left >= -1) continue
    if (r.right <= 0 || r.left >= vw) {
      // wholly off the screen: a drawer or a skip link waiting, unless nothing brings it in
      const s = getComputedStyle(el)
      if (s.position === 'fixed' || s.position === 'absolute' || el.closest('[aria-hidden="true"], [hidden], [inert]')) continue
    }
    if (scrolls(el)) continue
    res.cut.push({ sig: sig(el), by: Math.round(Math.max(r.right - vw, -r.left)), text: text(el).slice(0, 40) })
  }

  // the targets axe found under the size, each with its box
  for (const sel of targets) {
    let el
    try {
      el = document.querySelector(sel)
    } catch {
      el = null
    }
    if (!el) continue
    const r = el.getBoundingClientRect()
    res.targets.push({ sig: sig(el), w: Math.round(r.width), h: Math.round(r.height), text: (text(el) || el.getAttribute('aria-label') || '').slice(0, 30) })
  }

  // every control under the size, unless it is a link in a line of text
  const CONTROL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch], [role=option], [role=menuitem], [role=radio]'
  for (const el of document.querySelectorAll(CONTROL)) {
    if (!shown(el) || el.disabled) continue
    const box = el.matches('input, select') ? (el.closest('label') ?? el) : el
    const r = box.getBoundingClientRect()
    if (r.width >= 23.5 && r.height >= 23.5) continue
    const line = el.parentElement
    const inText = getComputedStyle(el).display === 'inline' && line && [...line.childNodes].some((n) => n.nodeType === 3 && n.textContent.replace(/[\s·,;:.()|/–—-]/g, '').length > 1)
    // a word of the scripture is a word in its line, and a drawing's marks are the drawing's
    if (inText || el.closest('.he') || el.closest('svg')) continue
    res.small.push({ sig: sig(el), w: Math.round(r.width), h: Math.round(r.height), text: (text(el) || el.getAttribute('aria-label') || '').slice(0, 30) })
  }

  // what only a tooltip says
  for (const el of document.querySelectorAll('[title]')) {
    if (!shown(el)) continue
    const title = el.getAttribute('title').trim()
    if (!title) continue
    const said = [text(el), el.getAttribute('aria-label') ?? '', el.getAttribute('aria-description') ?? ''].map((s) => s.trim().toLowerCase())
    if (said.includes(title.toLowerCase())) continue
    res.titles.push({ sig: sig(el), title: title.slice(0, 90), text: text(el).slice(0, 24), control: el.matches('a[href], button, input, select, summary, [role=button]') })
  }
  for (const el of document.querySelectorAll('svg title')) {
    const host = el.parentElement
    if (!host || !shown(host.closest('svg'))) continue
    res.svgTitles.push({ sig: sig(host.tagName === 'svg' ? host : (host.closest('svg') ?? host)) + ' > ' + name(host), title: text(el).slice(0, 90) })
  }

  for (const el of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]), select, textarea')) {
    if (!shown(el)) continue
    const px = parseFloat(getComputedStyle(el).fontSize)
    if (px < 16) res.inputs.push({ sig: sig(el), px: Math.round(px * 10) / 10 })
  }

  for (const el of document.querySelectorAll('.table-wrap')) {
    if (shown(el) && el.scrollWidth > el.clientWidth + 1) res.tables.push({ sig: sig(el.querySelector('table') ?? el), times: Math.round((10 * el.scrollWidth) / el.clientWidth) / 10 })
  }

  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el)
    if (s.position !== 'fixed' && s.position !== 'sticky') continue
    if (!shown(el)) continue
    const r = el.getBoundingClientRect()
    if (r.width < vw * 0.6 || el.closest('table')) continue
    res.bars.push({ sig: sig(el), position: s.position, top: Math.round(r.top), h: Math.round(r.height), share: Math.round((100 * r.height) / vh) })
  }
  return res
}

async function audit(dir) {
  const base = flags.base ?? 'http://127.0.0.1:8778'
  const langs = (flags.langs ?? 'en,he').split(',')
  const themes = flags.shots ? (flags.themes ?? 'light,dark').split(',') : ['light']
  mkdirSync(dir, { recursive: true })
  const jobs = []
  for (const route of routes()) {
    if (flags.only && !route.includes(flags.only)) continue
    for (const lang of langs) for (const theme of themes) jobs.push({ route, lang, theme, name: `${slug(route)}.${lang}.${theme}` })
  }
  const names = new Set()
  for (const job of jobs) {
    while (names.has(job.name)) job.name += '_'
    names.add(job.name)
  }
  const browser = await launch()
  const pages = {}
  let next = 0
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++]
      const context = await phone(browser, Boolean(flags.landscape))
      await context.addInitScript(
        ([lang, theme]) => {
          localStorage.setItem('bsim.locale', lang)
          localStorage.setItem('bsim.theme', theme)
        },
        [job.lang, job.theme],
      )
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
      try {
        await page.goto(base + job.route, { waitUntil: 'networkidle', timeout: 45_000 })
        await page.locator('main h1').first().waitFor({ timeout: 15_000 }).catch(() => errors.push('no h1'))
        await page.waitForFunction(() => !document.querySelector('main .status[role="status"], main .list-placeholder'), null, { timeout: 15_000 }).catch(() => errors.push('still loading'))
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(250)
        if (job.theme === themes[0]) {
          const found = await new AxeBuilder({ page }).withRules(['target-size']).analyze()
          const targets = found.violations.flatMap((v) => v.nodes.map((n) => String(n.target[n.target.length - 1])))
          pages[`${job.route} ${job.lang}`] = { route: job.route, lang: job.lang, ...(await page.evaluate(measure, targets)), ...(errors.length ? { errors } : {}) }
        }
        if (flags.shots) {
          const height = await page.evaluate(() => document.documentElement.scrollHeight)
          await page.screenshot({ path: join(dir, `${job.name}.png`), fullPage: true, clip: { x: 0, y: 0, width: flags.landscape ? 800 : 390, height: Math.min(height, MAX_H) } })
        }
      } catch (e) {
        pages[`${job.route} ${job.lang}`] = { route: job.route, lang: job.lang, errors: [...errors, String(e).slice(0, 200)] }
      }
      await context.close()
      if (next % 50 === 0) console.log(`${next} / ${jobs.length}`)
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker))
  await browser.close()

  // one line per place: how many pages show it, the first of them, a sample
  const kinds = ['cut', 'targets', 'small', 'titles', 'svgTitles', 'inputs', 'tables', 'bars']
  const summary = { pages: Object.keys(pages).length, overflow: [], errors: [] }
  for (const kind of kinds) summary[kind] = {}
  for (const [key, p] of Object.entries(pages)) {
    if (p.errors) summary.errors.push({ page: key, errors: p.errors })
    if (p.overflow > 1) summary.overflow.push({ page: key, by: p.overflow })
    for (const kind of kinds) {
      const seen = new Set()
      for (const f of p[kind] ?? []) {
        const row = (summary[kind][f.sig] ??= { pages: 0, n: 0, first: key, sample: f })
        row.n++
        if (!seen.has(f.sig)) row.pages++
        seen.add(f.sig)
        if ((kind === 'targets' || kind === 'small') && f.w * f.h < row.sample.w * row.sample.h) row.sample = f
        if (kind === 'tables' && f.times > row.sample.times) row.sample = f
        if (kind === 'cut' && f.by > row.sample.by) row.sample = f
      }
    }
  }
  for (const kind of kinds) summary[kind] = Object.fromEntries(Object.entries(summary[kind]).sort((a, b) => b[1].pages - a[1].pages))
  writeFileSync(join(dir, 'audit.json'), JSON.stringify({ summary, pages }, null, 1))
  console.log(`${summary.pages} pages measured; ${summary.overflow.length} scroll sideways; ${summary.errors.length} with an error`)
  for (const kind of kinds) console.log(`${kind}: ${Object.keys(summary[kind]).length} places`)
}

if (!out) {
  console.error('usage: node scripts/touch-audit.mjs <dir> [--shots] [--landscape] [--langs=en,he] [--only=text]')
  process.exit(2)
}
await audit(resolve(out))
