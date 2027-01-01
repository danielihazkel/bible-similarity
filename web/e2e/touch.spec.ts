import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { PAGES } from './pages'
import { touchFaults } from './touch'

// The viewer under a finger (M182, D171): the `touch` project of the fixture e2e, a 390 × 800
// phone that has touch and no hover. On every route, in both interface languages: the rules of
// e2e/touch.ts, and axe's `target-size` (WCAG 2.5.8). Then what a tap, a drag and a pinch do
// where a mouse hovered or a keyboard closed.

async function loads(page: Page, path: string, locale = 'en') {
  await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
  await page.goto(path)
  await expect(page.locator('main h1').first()).not.toBeEmpty()
  await expect(page.locator('p.status[role="status"], .list-placeholder')).toHaveCount(0)
  await expect(page.locator('.status.error')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

for (const locale of ['en', 'he'])
  for (const path of PAGES) {
    test(`a finger's rules, ${locale}: ${path}`, async ({ page }) => {
      await loads(page, path, locale)
      expect(await touchFaults(page)).toEqual([])
      // the family tree's canvas is dragged under its own buttons: a person they cover is moved out
      const found = await new AxeBuilder({ page }).withRules(['target-size']).exclude('.gt-viewport').analyze()
      expect(found.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([])
    })
  }

test('every mode of the list can be reached', async ({ page }) => {
  await loads(page, '/genesis/1/1')
  const modes = page.locator('.segmented').first().locator('button')
  await expect(modes).toHaveCount(7)
  const boxes = await modes.evaluateAll((bs) => bs.map((b) => [b.getBoundingClientRect().left, b.getBoundingClientRect().right]))
  for (const [left, right] of boxes) {
    expect(left).toBeGreaterThanOrEqual(0)
    expect(right).toBeLessThanOrEqual(390)
  }
  await modes.last().tap()
  await expect(page).toHaveURL(/mode=teamim/)
  await expect(modes.last()).toHaveAttribute('aria-checked', 'true')
})

test('a tap shows what a tooltip holds; a control keeps its tap', async ({ page }) => {
  await loads(page, '/genesis/1/1')
  const tip = page.locator('.title-tip.open')
  const tag = page.locator('span.phrase-tag[title]').first()
  await tag.scrollIntoViewIfNeeded()
  const said = (await tag.getAttribute('title'))!
  await expect(async () => {
    await tag.tap() // the list may still be filling in, and a page that moves closes the tip
    await expect(tip).toHaveText(said, { timeout: 1000 })
  }).toPass()
  // inside the screen
  const box = (await tip.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  await page.locator('main h1').tap()
  await expect(tip).toHaveCount(0)
  // a button with a tooltip does its own thing (one that writes nothing: the labels are the
  // server's, and another test's)
  const keep = page.locator('.hit-actions button.linkish').first()
  await expect(keep).toHaveAttribute('title', 'Keep the shared words highlighted')
  await keep.tap()
  await expect(tip).toHaveCount(0)
  // how close a hit is opens what it rests on (D176)
  const close = page.locator('.breakdown').first()
  await close.locator('summary').tap()
  await expect(close.locator('.breakdown-body')).toBeVisible()
  await expect(close.locator('.breakdown-body')).toContainText('Fused score')
  await expect(tip).toHaveCount(0)
  // no line of keys where there are none
  await expect(page.locator('.keys-hint').first()).toBeHidden()
})

test('a tap on a drawing’s mark and on a word of the reader says what a hover says', async ({ page }) => {
  await loads(page, '/map')
  const cell = page.locator('rect.aff-cell').first()
  await cell.scrollIntoViewIfNeeded()
  await cell.tap({ force: true })
  await expect(page.locator('.title-tip.open')).toContainText('Genesis ↔ Exodus')
  // a word under a layer: its note beside it, and its panel as before
  await page.goto('/read/genesis/1')
  const word = page.locator('main [data-word][title]').first()
  await word.tap()
  await expect(page.locator('.title-tip.open')).toContainText('Leitwort')
  await expect(page.locator('.word-panel')).toBeVisible()
})

test('the reader: the text on the first screen, the layers under one button', async ({ page }) => {
  await loads(page, '/read/genesis/1')
  const fold = page.locator('.layer-fold')
  await expect(fold).toHaveText('Layers · 3 on')
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.layer-toggle').first()).toBeHidden()
  await expect(page.locator('details.reader-key')).not.toHaveAttribute('open', '')
  const top = await page.locator('.reader-text').evaluate((e) => e.getBoundingClientRect().top)
  expect(top).toBeLessThan(480) // the upper 60% of the screen
  await fold.tap()
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.layer-toggle:visible')).toHaveCount(18)
  await page.locator('.layer-toggle', { hasText: 'Places' }).tap()
  await expect(fold).toHaveText('Layers · 4 on')
  // the key opens, and the address says so (it is folded on a phone unless asked for)
  await page.locator('details.reader-key summary').tap()
  await expect(page).toHaveURL(/key=1/)
})

test('the tour’s bar folds; the jump box has a button to close it', async ({ page }) => {
  await loads(page, '/masorah?tour=numbers&step=3')
  const bar = page.locator('.tour-bar')
  const before = (await bar.boundingBox())!.height
  await page.locator('.tour-bar-fold').tap()
  await expect(page.locator('.tour-bar-caption')).toBeHidden()
  expect((await bar.boundingBox())!.height).toBeLessThan(before * 0.6)
  await page.locator('.tour-bar-fold').tap()
  await expect(page.locator('.tour-bar-caption')).toBeVisible()
  await page.locator('.jump-open').tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.locator('.jump-close').tap()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a table wider than the screen fades at the side that holds more', async ({ page }) => {
  for (const locale of ['en', 'he']) {
    await loads(page, '/place-lists', locale)
    const wrap = page.locator('.table-wrap').first()
    await expect(wrap).toHaveClass(/more-end/)
    await expect(wrap).not.toHaveClass(/more-start/)
    expect(await wrap.evaluate((e) => getComputedStyle(e).maskImage)).toContain('linear-gradient')
    // at its far end the other side fades (a right-to-left box counts down from 0)
    await wrap.evaluate((e) => e.scrollTo({ left: (document.documentElement.dir === 'rtl' ? -1 : 1) * e.scrollWidth }))
    await expect(wrap).toHaveClass(/more-start/)
    await expect(wrap).not.toHaveClass(/more-end/)
    // a table that fits has no fade: the same one on a screen wide enough for it (which table fits
    // a phone depends on the machine's fonts, so no table of the page is taken to)
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(wrap).toHaveClass(/fits/)
    await expect(wrap).not.toHaveClass(/more-/)
    expect(await wrap.evaluate((e) => getComputedStyle(e).maskImage)).toBe('none')
    await page.setViewportSize({ width: 390, height: 800 })
  }
})

test('the graphs: labels at their size, room around a circle, a pinch zooms', async ({ page, context }) => {
  for (const [path, graph] of [
    ['/neighbourhood/genesis/1/1', 'svg.nbh-graph'],
    ['/network', 'svg.network-graph'],
  ]) {
    await loads(page, path)
    const svg = page.locator(graph)
    await svg.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    // a label is read at its own size, whatever the drawing's
    const label = await svg.locator('text').first().evaluate((t) => t.getBoundingClientRect().height)
    expect(label).toBeGreaterThanOrEqual(13)
    const room = await svg.locator('.nbh-hit, .node-hit').first().evaluate((c) => c.getBoundingClientRect().width)
    expect(room).toBeGreaterThanOrEqual(23.5)
    // two fingers apart: the drawing grows, the page stays
    const box = (await svg.boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const cdp = await context.newCDPSession(page)
    const points = (d: number) => [
      { x: x - d, y, id: 1 },
      { x: x + d, y, id: 2 },
    ]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(30) })
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(30 + 10 * i) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(svg.locator('g').first()).toHaveAttribute('transform', /scale\((?!1\))/)
  }
  // the map: room around a dot that counts as it
  await loads(page, '/places')
  const hit = await page.locator('.geo-map .geo-hit').first().evaluate((c) => c.getBoundingClientRect().width)
  expect(hit).toBeGreaterThanOrEqual(23.5)
})
