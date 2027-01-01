import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { PAGES } from './pages'
import { stickyOffsets, tableFaults } from './tables'

// CI end-to-end tests against `bsim fixture-serve`: the tiny synthetic DB of `bsim.fixture` (six
// verses in Genesis and Exodus, verse and chapter units, made-up lists, analyses and word senses). Every page
// renders a heading without an error box or a console error, in both interface languages, with
// no serious axe violations. smoke.spec.ts checks the same pages against the real data.
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  // the fixture has no parasha units: this week's reading answers 503 and the home page leaves its
  // line out, as it should (M136); the browser still logs the response, once for each such answer
  let week503 = 0
  page.on('response', (r) => {
    if (r.status() === 503 && new URL(r.url()).pathname === '/api/week') week503++
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    if (week503 > 0 && m.text().includes('status of 503')) {
      week503--
      return
    }
    errors.push(m.text())
  })
  return errors
}

// A page has loaded when its heading is there and no `Loading` is left (not `networkidle`, which
// Playwright advises against: it waits on every request and so on the page's timing)
// `main h1`: the page as the viewer draws it, not what the server wrote for a reader without
// scripts (D175), whose heading is there, hidden, from the start
async function loads(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator('main h1').first()).not.toBeEmpty()
  await expect(page.locator('p.status[role="status"], .list-placeholder')).toHaveCount(0)
  await expect(page.locator('.status.error')).toHaveCount(0)
}

/** On a phone the reader's layers are under one button and its key starts folded (M182): the
 * layers opened, so that a test can switch them. */
async function openLayers(page: Page) {
  const fold = page.locator('.layer-fold[aria-expanded="false"]')
  await expect(page.locator('.layer-panel')).toBeVisible()
  if (await fold.count()) await fold.click()
}

for (const path of PAGES) {
  test(`loads ${path}`, async ({ page }) => {
    const errors = collectErrors(page)
    await loads(page, path)
    expect(errors).toEqual([])
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)
    // a table that scrolls sideways in its wrapper can be reached from the keyboard (M167)
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll('.table-wrap')].filter((w) => w.scrollWidth > w.clientWidth + 1 && !w.hasAttribute('tabindex')).length))
      .toBe(0)
    // the one table style, number columns at the end, the statistics' headings as terms (M175)
    expect(await tableFaults(page)).toEqual([])
  })
}

test('a verse lists its similar verses and links to them', async ({ page }) => {
  await page.goto('/genesis/1/1')
  const hits = page.locator('.hit')
  await expect(hits.first()).toBeVisible()
  expect(await hits.count()).toBeGreaterThan(0)
})

test('a verse page says what the analyses found and links to the filtered lists', async ({ page }) => {
  await page.goto('/genesis/1/2?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await expect(bar).toBeVisible()
  await bar.getByRole('link', { name: /parallel with a borrowing estimate/ }).click()
  await expect(page).toHaveURL(/\/borrowing\?unit=v%3A1/)
  await expect(page.locator('.unit-filter')).toBeVisible()
  await expect(page.locator('.borrow-pair')).toHaveCount(1)
})

test('a verse page names its places, its hidden names and its letter value', async ({ page }) => {
  await page.goto('/genesis/1/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: /1 place on the map, most named אמר/ }).click()
  await expect(page).toHaveURL(/\/places\?unit=v%3A0/)
  await expect(page.locator('.geo-pt')).toHaveCount(1)
  await page.goBack()
  await bar.getByRole('link', { name: /name read through atbash or albam \(יהוה read as מצפץ\)/ }).click()
  await expect(page).toHaveURL(/\/ciphers\?unit=v%3A0/)
  await expect(page.locator('.cipher-hit')).toHaveCount(1)
  await page.goBack()
  await bar.getByRole('link', { name: /^letter value / }).click()
  await expect(page).toHaveURL(/\/gematria\?q=\d+&view=verses/)
})

test('a chapter whose lines fall like a lament links to the stresses of its lines', async ({ page }) => {
  await page.goto('/genesis/1/2?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: /lines fall like a lament/ }).click()
  await expect(page).toHaveURL(/\/genesis\/1\?halves=1&meter=1/)
  await expect(page.locator('.source .meter-badge').first()).toHaveText('3:1')
  await page.goto('/poetry?view=meter')
  await expect(page.getByRole('heading', { name: 'Does Lamentations fall?' })).toBeVisible()
})

test('a verse with two words of one root links to them, and on to the root', async ({ page }) => {
  await page.goto('/genesis/1/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: /pair of words of one root/ }).click()
  await expect(page).toHaveURL(/\/roots\?unit=v%3A0/)
  await expect(page.locator('.root-pair')).toHaveCount(1)
  await page.locator('.root-pair').getByRole('link', { name: /root/ }).click()
  await expect(page).toHaveURL(/\/root\/7218/)
  await expect(page.locator('.root-members .lemma-chip')).toHaveCount(1)
})

test('the unit page opens the layered reader, whose layers paint the words', async ({ page }) => {
  await page.goto('/genesis/1')
  await page.getByRole('link', { name: 'Read with layers' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1$/)
  // speakers and turns are on by default: Genesis 1:2 is spoken, a turn comes before 1:3
  await expect(page.locator('.reader-text .spk')).toHaveCount(2)
  await expect(page.locator('.reader-gap.gap-turn')).toHaveCount(1)
  await openLayers(page)
  await page.getByRole('button', { name: 'Wordplay' }).click()
  await expect(page).toHaveURL(/layers=speakers%2Cleitworte%2Cwordplay%2Cturns/)
  await expect(page.locator('.reader-text .wp')).toHaveCount(2)
  await page.locator('.reader-text .wp').first().click()
  await expect(page.locator('.reader-text .wp-partner')).toHaveCount(1)
  await page.getByRole('link', { name: /Next/ }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/2\?layers=/)
})

test('gematria: a word in each system, its forms and lemmas, and a verse total from the reader', async ({ page }) => {
  await page.goto('/gematria?q=%D7%A8%D7%90%D7%A9%D7%99%D7%AA')
  await expect(page.getByText(/The value of ראשית in each system/)).toBeVisible()
  await expect(page.getByText(/911 \(Standard\): 1 written form \(4 words in the text\), 1 lemma and 0 verses\./)).toBeVisible()
  await expect(page.locator('.gm-forms li')).toHaveCount(1)
  // the word's value in each system: one choice of a few (M174)
  await page.locator('.gm-systems').getByRole('radio', { name: /Ordinal/ }).click()
  await expect(page).toHaveURL(/system=ordinal/)
  await page.goto('/read/genesis/1?layers=gematria')
  await expect(page.locator('.reader-text .w-mark').first()).toHaveText('=913')
  await page.locator('.gm-total').first().click()
  await expect(page).toHaveURL(/\/gematria\?q=1282&view=verses$/)
  await expect(page.locator('.hit')).toHaveCount(1)
})

test('atbash and albam: the checks, a name read through a swap, and its chapter', async ({ page }) => {
  // every swap, not only those named in advance (the default since M159)
  await page.goto('/ciphers?known=0')
  await expect(page.locator('.dlg-verdict')).toHaveCount(4)
  await expect(page.locator('.cipher-hit')).toHaveCount(2)
  await page.getByRole('radio', { name: 'Atbash' }).click()
  await expect(page).toHaveURL(/\/ciphers\?known=0&cipher=atbash$/)
  await expect(page.locator('.cipher-hit')).toHaveCount(1)
  await expect(page.locator('.cipher-hit .w-shared')).toHaveCount(1)
  await page.goto('/findings')
  await page.getByRole('link', { name: /Atbash and albam/ }).first().click()
  await expect(page).toHaveURL(/\/ciphers/)
})

test('the Masorah’s counts: the middles against ours, the totals and their findings', async ({ page }) => {
  await page.goto('/masorah')
  await expect(page.locator('.msr-middle')).toHaveCount(4)
  await expect(page.locator('.msr-middle .dlg-verdict')).toHaveText(['off', 'lands', 'lands', 'off'])
  await page.getByRole('radio', { name: 'As read' }).click()
  await expect(page).toHaveURL(/\/masorah\?text=qere$/)
  await expect(page.locator('.msr-middle').first()).toContainText('It falls 4 letters after ours')
  await expect(page.locator('.msr-totals tbody tr')).toHaveCount(2)
  await page.goto('/findings')
  await page.getByRole('link', { name: /The Masorah’s counts/ }).first().click()
  await expect(page).toHaveURL(/\/masorah/)
})

test('places on the map: the points, a place panel, the unit page and the reader', async ({ page }) => {
  await page.goto('/places')
  await expect(page.locator('.geo-pt')).toHaveCount(2)
  await expect(page.locator('.geo-land')).toHaveCount(1)
  await page.locator('.place-list').getByRole('button', { name: 'אמר' }).click()
  await expect(page).toHaveURL(/\/places\?p=1$/)
  await expect(page.locator('.place-panel')).toContainText('31.78° N, 35.23° E')
  await expect(page.locator('.place-verse')).toHaveCount(2)
  await page.getByRole('radio', { name: 'Regions' }).click()
  await expect(page.locator('.geo-pt')).toHaveCount(1)
  await page.goto('/genesis/1')
  const where = page.getByRole('region', { name: 'Where this happens' })
  await expect(where.locator('.geo-pt')).toHaveCount(1)
  await where.getByRole('link', { name: 'Open on the map' }).click()
  await expect(page).toHaveURL(/\/places\?unit=c%3A0%3A1$/)
  await page.goto('/read/genesis/1?layers=places')
  await expect(page.locator('.reader-text .pl-town')).toHaveCount(2)
})

test('equal values: the tests, the equivalences, Genesis 1:1 and the pairs', async ({ page }) => {
  await page.goto('/gematria-links')
  await expect(page.locator('.gl-tests')).toHaveCount(2)
  await expect(page.locator('.gl-tests').first().locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('.gl-eq tbody tr')).toHaveCount(2)
  await expect(page.locator('.gl-props tbody tr')).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'v:3' })).toHaveAttribute('href', '/en/genesis/2/1')
  await expect(page.locator('.gl-pairs li')).toHaveCount(1)
  await page.getByRole('checkbox', { name: 'With pairs spelled alike' }).click()
  await expect(page.locator('.gl-pairs li')).toHaveCount(2)
  await page.goto('/findings')
  await page.getByRole('link', { name: /Equal values, related words\?/ }).first().click()
  await expect(page).toHaveURL(/\/gematria-links/)
})

test('place lists: a list against its shuffles, its path on the map, the districts', async ({ page }) => {
  await page.goto('/place-lists')
  const lists = page.locator('.pls-table').first().locator('tbody tr')
  await expect(lists).toHaveCount(1)
  await expect(lists.first()).toContainText('441 km')
  await expect(lists.first().locator('.dlg-verdict')).toHaveText('holds')
  await expect(page.locator('.pls-detail .geo-pt')).toHaveCount(2)
  await expect(page.locator('.pls-path.text')).toHaveCount(1)
  await expect(page.locator('.pls-bar')).toHaveCount(4)
  await expect(page.locator('.pls-steps li')).toHaveCount(2)
  await page.getByRole('radio', { name: 'A short path' }).click()
  await expect(page).toHaveURL(/show=short/)
  await expect(page.locator('.pls-path.short')).toHaveCount(1)
  await expect(page.locator('.pls-districts .geo-pt')).toHaveCount(2)
  await expect(page.locator('.pls-districts tbody tr')).toHaveCount(2)
  await page.goto('/findings')
  await page.getByRole('link', { name: /Place lists on the ground/ }).first().click()
  await expect(page).toHaveURL(/\/place-lists/)
})

test('the geographic arc: a book’s chapters on the map, a known move, the oracles', async ({ page }) => {
  await page.goto('/place-arc')
  await expect(page.getByRole('heading', { name: 'The path of Genesis' })).toBeVisible()
  await expect(page.locator('.pa-book .geo-pt')).toHaveCount(2)
  await expect(page.locator('.pa-book .pa-path')).toHaveCount(1)
  await expect(page.locator('.pa-chapters li')).toHaveCount(2)
  await expect(page.locator('.pa-chapters li').nth(1)).toContainText('270 km')
  await page.getByRole('button', { name: 'Show Exodus on the map' }).click()
  await expect(page).toHaveURL(/book=1/)
  await expect(page.getByRole('heading', { name: 'The path of Exodus' })).toBeVisible()
  await expect(page.locator('.pa-chapters .type-tag')).toHaveCount(1)
  await expect(page.locator('.pa-moves tbody tr')).toHaveCount(1)
  await expect(page.locator('.pa-moves .dlg-verdict')).toHaveText('holds')
  await expect(page.locator('.pa-moves .geo-pt')).toHaveCount(2)
  await expect(page.locator('.pa-oracle-chapters tbody tr')).toHaveCount(1)
  await page.goto('/findings')
  await page.getByRole('link', { name: /The geographic arc/ }).first().click()
  await expect(page).toHaveURL(/\/place-arc/)
})

test('places named together: the test, the decay, the leads and the pairs', async ({ page }) => {
  await page.goto('/place-links')
  await expect(page.getByText(/1 pairs of 2 places|1 pair/).first()).toBeVisible()
  await expect(page.locator('.plk-table').first().locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('.plk-dot.far')).toHaveCount(1)
  await expect(page.locator('.plk-bins tbody tr')).toHaveCount(2)
  await expect(page.locator('.plk-leads .dlg-verdict')).toHaveText('holds')
  await expect(page.locator('.plk-leads tbody tr')).toHaveCount(1)
  await expect(page.locator('.plk-leads .plk-link')).toHaveCount(1)
  await expect(page.locator('.plk-pairs li')).toHaveCount(1)
  await page.locator('.plk-leads tbody a').first().click()
  await expect(page).toHaveURL(/place=1/)
  await expect(page.getByRole('button', { name: 'Show every pair' })).toBeVisible()
  await page.goto('/findings')
  await page.getByRole('link', { name: /Named together, near together/ }).first().click()
  await expect(page).toHaveURL(/\/place-links/)
})

/** Drag the family tree until an element inside it is in the middle part of the view. */
async function dragIntoView(page: Page, target: Locator) {
  for (let i = 0; i < 6; i++) {
    const vp = (await page.locator('.gt-viewport').boundingBox())!
    const b = (await target.boundingBox())!
    const cx = vp.x + vp.width / 2
    const cy = vp.y + vp.height / 2
    const dx = cx - (b.x + b.width / 2)
    const dy = cy - (b.y + b.height / 2)
    if (Math.abs(dx) < vp.width / 4 && Math.abs(dy) < vp.height / 4) return
    const step = (d: number, room: number) => Math.max(-room, Math.min(room, d))
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + step(dx, vp.width / 2 - 10), cy + step(dy, vp.height / 2 - 10), { steps: 8 })
    await page.mouse.up()
  }
}

test('the family tree: the rabbis’ reading of a person, with its passage on Sefaria', async ({ page }) => {
  await page.goto('/genealogy?p=1')
  const card = page.getByRole('region', { name: 'Person' }).locator('.gt-identity')
  await expect(card.locator('p').first()).toHaveText('The rabbis read as the same person as שת · Read as one.')
  await expect(card.getByRole('link', { name: /בבלי מגילה יד ע״א/ })).toHaveAttribute('href', 'https://www.sefaria.org/Megillah.14a.13?lang=he')
  await card.getByRole('button', { name: 'שת' }).click()
  await expect(page).toHaveURL(/\/genealogy\?p=4$/)
  await expect(page.getByRole('region', { name: 'Person' }).locator('.gt-identity p').first()).toHaveText('The rabbis read as the same person as אדם · Read as one.')
})

test('the family tree: open and close, a person and the verses, search, a phone', async ({ page }) => {
  await page.goto('/genealogy')
  await expect(page.getByText(/13 people and 12 parent links/)).toBeVisible()
  const node = (he: string) => page.locator('.gt-node').filter({ has: page.locator('.gt-name', { hasText: he }) })
  await expect(node('יבל')).toHaveCount(1)
  // spouses beside as avatars (D103): Adah's and Zillah's children hang from the line to each, so no mother headers
  await expect(page.locator('.gt-spouse')).toHaveText(['חוה', 'עדה', 'צלה'])
  await expect(page.locator('.gt-header', { hasText: /^by / })).toHaveCount(0)
  await expect(page.locator('.gt-header', { hasText: 'not stated (1)' })).toHaveCount(1)
  await expect(node('אנוש')).toHaveClass(/conflict/)
  await expect(page.locator('.gt-edges .gt-edge.desc')).toHaveCount(1)
  // the tree fills the screen (D103): on a phone, drag Lamech into view first, as a reader would
  await dragIntoView(page, node('למך').getByRole('button', { name: 'Hide those below' }))
  await node('למך').getByRole('button', { name: 'Hide those below' }).click()
  await expect(node('יבל')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show 3 people below' }).click()
  await expect(node('יבל')).toHaveCount(1)
  await node('אנוש').locator('.gt-name').click()
  await expect(page).toHaveURL(/\/genealogy\?p=10$/)
  const panel = page.getByRole('region', { name: 'Person' })
  await expect(panel.locator('.gt-conflict .gt-link')).toHaveCount(2)
  await expect(panel.locator('.gt-proof .w-focus').first()).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  // search opens the line to Balaam, under "unattached"
  await page.getByRole('searchbox', { name: 'Find a person' }).fill('בלעם')
  await page.locator('.gt-matches').getByRole('button', { name: 'בלעם' }).click()
  await expect(page).toHaveURL(/p=13$/)
  await expect(node('בלעם')).toHaveClass(/selected/)
  await expect(page.locator('.gt-node .gt-name', { hasText: 'Exodus' })).toHaveCount(1)
  // drag moves the tree without choosing anyone
  const canvas = page.locator('.gt-canvas')
  const before = await canvas.getAttribute('style')
  await page.locator('.gt-viewport').scrollIntoViewIfNeeded()
  const box = (await page.locator('.gt-viewport').boundingBox())!
  // between the tree's top edge and whatever covers its lower part (a phone's bottom sheet)
  const side = await page.locator('.gt-side').boundingBox()
  const bottom = side && side.y > box.y ? Math.min(side.y, box.y + box.height) : box.y + box.height
  const y = (box.y + bottom) / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 100, y + 60, { steps: 6 })
  await page.mouse.up()
  await expect(canvas).not.toHaveAttribute('style', before!)
  await expect(page).toHaveURL(/p=13$/)
  // a phone: the panel is a bottom sheet
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(panel).toBeVisible()
  expect(await page.locator('.gt-side').evaluate((e) => getComputedStyle(e).position)).toBe('fixed')
  // the person is in the middle of what the sheet leaves free, though it covers most of the tree
  await panel.getByRole('button', { name: 'Show in the tree' }).click()
  const middle = async () => {
    const b = (await node('בלעם').boundingBox())!
    return Math.round(Math.abs(b.x + b.width / 2 - 195))
  }
  await expect.poll(middle).toBeLessThan(12)
  const face = (await node('בלעם').locator('.gt-avatar').boundingBox())!
  const field = (await page.locator('.gt-search').boundingBox())!
  expect(face.y).toBeGreaterThanOrEqual(field.y + field.height)
  expect(face.y + face.height).toBeLessThan((await page.locator('.gt-side').boundingBox())!.y)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.gt-side')).toBeHidden()
})

test('letters at equal skips: the counts against the controls, the names, the tradition', async ({ page }) => {
  await page.goto('/els')
  await expect(page.getByText(/2 names at skips of 2 to 1,000 letters/)).toBeVisible()
  await expect(page.locator('.els-table').first().locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('.els-dot')).toHaveCount(6)
  await expect(page.locator('.els-terms tbody tr')).toHaveCount(2)
  await expect(page.locator('#known tbody tr')).toContainText('from letter 6 of the verse')
  await page.goto('/findings')
  await page.getByRole('link', { name: /Letters at equal skips/ }).first().click()
  await expect(page).toHaveURL(/\/els/)
})

test('a place name shows where it lies: its site, kind and point', async ({ page }) => {
  await page.goto('/names?e=559')
  const sites = page.locator('.entity-sites li')
  await expect(sites).toHaveCount(1)
  await expect(sites.first()).toContainText('Town')
  await expect(sites.first()).toContainText('31.78° N, 35.23° E · identification voted 640 / 1,000')
  await expect(page.getByText('In SDBH’s domains, mostly a place.')).toBeVisible()
})

test('a verse in two refrains links to them, and on to the refrain in its passage', async ({ page }) => {
  await page.goto('/genesis/1/3?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '2 refrains' }).click()
  await expect(page).toHaveURL(/\/refrains\?unit=v%3A2&all=1/)
  await expect(page.locator('li.refrain')).toHaveCount(2)
  await page.locator('li.refrain').first().getByRole('link', { name: 'Read in the passage' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=refrains/)
  await expect(page.locator('.reader-text .rf')).toHaveCount(8)
})

test('a psalm links to its form and turn, and on to its words of distress and praise', async ({ page }) => {
  await page.goto('/genesis/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '1 psalm: its genre, form and turn' }).click()
  await expect(page).toHaveURL(/\/psalms\?unit=c%3A0%3A1/)
  await expect(page.locator('li.psalm')).toHaveCount(1)
  await expect(page.getByRole('img', { name: /Mood of/ })).toBeVisible()
  await page.locator('li.psalm').getByRole('link', { name: 'Read with its mood' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=mood/)
  await expect(page.locator('.reader-text .md-praise').first()).toBeVisible()
  await expect(page.locator('.reader-text .md-distress').first()).toBeVisible()
})

test('a chapter of the Pentateuch opens in the reader with its side of the P / non-P split', async ({ page }) => {
  await page.goto('/genesis/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '3 verses on the P-like side' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=sources/)
  await expect(page.locator('.reader-text .src-tag')).toHaveCount(3)
  await expect(page.locator('.reader-text .src-differs')).toHaveCount(1)
  // the link is in the key, which a phone starts folded (M182)
  const key = page.locator('details.reader-key')
  if (!(await key.evaluate((d: HTMLDetailsElement) => d.open))) await key.locator('summary').click()
  await page.getByRole('link', { name: "The split on the Pentateuch's sources page" }).click()
  await expect(page.getByRole('heading', { name: "The Pentateuch's sources", level: 1 })).toBeVisible()
})

test('a chapter with an exchange links to who speaks to whom, and on to the reader', async ({ page }) => {
  await page.goto('/genesis/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '1 exchange between two speakers' }).click()
  await expect(page).toHaveURL(/\/speech\?view=dialogue&book=0$/)
  await expect(page.getByRole('img', { name: /most active speakers of/ })).toBeVisible()
  await expect(page.locator('.dlg-verdict.holds')).toHaveCount(2)
  await expect(page.locator('.dlg-exchange')).toHaveCount(1)
  await page.locator('.dlg-exchange').getByRole('link').click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=speakers/)
  await expect(page.locator('.reader-legend')).toContainText('to 4872')
})

test('a chapter with a numerical saying and a list links to them on the Numbers and lists page', async ({ page }) => {
  await page.goto('/genesis/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '2 graded numerical sayings and lists' }).click()
  await expect(page).toHaveURL(/\/forms\?unit=c%3A0%3A1$/)
  await expect(page.locator('.dlg-verdict')).toHaveCount(3)
  await expect(page.locator('.saying')).toHaveCount(1)
  await expect(page.locator('.saying .w-shared')).toHaveCount(2)
  await page.getByRole('radio', { name: 'Lists' }).click()
  await expect(page).toHaveURL(/\/forms\?view=lists$/)
  await expect(page.locator('.list')).toHaveCount(2)
  await expect(page.locator('.list').first()).toContainText('genealogy')
})

test('pattern search: a query, its verses with the words marked, a book, and a broken query', async ({ page }) => {
  await page.goto('/query')
  const box = page.getByRole('searchbox', { name: 'Query' })
  await box.fill('[lemma=430] [lemma=559] ..2 [lemma=3068]')
  await box.press('Enter')
  await expect(page.getByText(/2 matches in 2 verses/)).toBeVisible()
  await expect(page.locator('.query-hit')).toHaveCount(2)
  await expect(page.locator('.query-hit').first().locator('.w-shared')).toHaveCount(3)
  await box.fill('[lemma=430] [pos=]')
  await box.press('Enter')
  await expect(page.getByRole('alert')).toContainText('A condition is key=value')
  await expect(page.locator('.query-problem mark')).toHaveText('pos=')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.getByRole('button', { name: '[form=imperative] ..4 [function=Voct pos=name]' }).click()
  await expect(page).toHaveURL(/\/query\?q=%5Bform%3Dimperative%5D/)
  await expect(page.getByText('Nothing matches this pattern.')).toBeVisible()
})

test('names of God: the checks, the strip, a book and the reader layer', async ({ page }) => {
  await page.goto('/divine')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(1)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('rect.dv-cell')).toHaveCount(3)
  await expect(page.locator('rect.dv-cell.dv-mid')).toHaveCount(1) // Genesis 1: יהוה 2, אלהים 2
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.getByRole('region', { name: 'Books' }).locator('tbody').getByRole('button').first().click()
  await expect(page).toHaveURL(/\/divine\?book=0/)
  await page.locator('#chapters').getByRole('link', { name: '1', exact: true }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=divine/)
  await expect(page.locator('.reader-text .dv')).toHaveCount(3)
  await expect(page.locator('.reader-text .dv-yhwh')).toHaveCount(1)
})

test('naming etiologies: the checks, the namings, a filter', async ({ page }) => {
  await page.goto('/etiologies')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(1)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('li.ety-naming')).toHaveCount(2)
  await expect(page.locator('li.ety-naming').first().locator('.w-focus')).toHaveText('דָּגָן')
  await expect(page.locator('li.ety-naming').first().locator('.w-shared')).toHaveText('רֵאשִׁית')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.getByRole('radio', { name: 'Beyond chance (1)' }).click()
  await expect(page).toHaveURL(/\/etiologies\?show=leads/)
  await expect(page.locator('li.ety-naming')).toHaveCount(1)
  await expect(page.locator('li.ety-lead')).toHaveCount(1)
})

test('resumptive repetition: the checks, the repetitions, a filter', async ({ page }) => {
  // every repetition, not only those named in advance (the default since M159)
  await page.goto('/brackets?show=all')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(1)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('li.brk-bracket')).toHaveCount(2)
  await expect(page.locator('li.brk-bracket').first().locator('.w-shared')).toHaveCount(3)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.getByRole('radio', { name: 'p ≤ 0.05' }).click()
  await expect(page).toHaveURL(/\/brackets\?show=strong/)
  await expect(page.locator('li.brk-bracket')).toHaveCount(1)
  await page.locator('li.brk-bracket').getByRole('link', { name: 'compare the two' }).click()
  await expect(page).toHaveURL(/\/compare\?a=genesis.1.1&b=genesis.2.2/)
})

test('retold speech: the checks, the groups, the passages and their changes, a filter', async ({ page }) => {
  await page.goto('/retold')
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(2)
  await expect(page.locator('table.rt-groups tbody tr')).toHaveCount(6)
  await expect(page.locator('li.rt-pair')).toHaveCount(2)
  await expect(page.locator('li.rt-pair').first().locator('.rt-teller').first()).toHaveText('First told by God')
  await expect(page.locator('li.rt-pair').first().locator('.w-diff-omitted')).toHaveCount(1)
  await expect(page.locator('li.rt-pair').nth(1).locator('.rt-teller').nth(1)).toHaveText('Told again by the narrator')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  // six groups and "all": a dropdown, by the toolbar's rule (M174)
  await page.getByRole('combobox', { name: 'Show' }).selectOption('carried')
  await expect(page).toHaveURL(/\/retold\?group=carried/)
  await expect(page.locator('li.rt-pair')).toHaveCount(1)
})

test('haftarot: the checks, the systems, a parasha and its chapters', async ({ page }) => {
  await page.goto('/haftarot')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(2)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('table.hf-modes tbody tr')).toHaveCount(3)
  await expect(page.locator('table.hf-table tbody tr')).toHaveCount(2)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.locator('table.hf-table tbody tr').first().getByRole('button').click()
  await expect(page).toHaveURL(/\/haftarot\?p=p%3ABereshit/)
  await expect(page.locator('.hf-chapters li')).toHaveCount(2)
  await expect(page.locator('.hf-chapters li.hf-hit')).toHaveCount(1)
})

test('chronology: the checks, the dates and their conflict, the reigns and the synchronisms', async ({ page }) => {
  await page.goto('/chronology')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(3)
  await expect(page.locator('table.ch-events tbody tr')).toHaveCount(5)
  await expect(page.locator('table.ch-events tbody tr.ch-conflict')).toHaveCount(1)
  await expect(page.locator('.ch-life')).toHaveCount(2)
  await expect(page.locator('.ch-reign')).toHaveCount(4)
  await expect(page.locator('svg.ch-chart line.ch-sync')).toHaveCount(2)
  await expect(page.locator('table.ch-syncs tbody tr').last()).toContainText('agrees')
  await page.locator('.ch-reigns summary').click()
  await expect(page.locator('.ch-reigns tbody tr')).toHaveCount(4)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('frameworks: the checks, the cycle slot by slot, a king and his verdict', async ({ page }) => {
  await page.goto('/frameworks')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(3)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('table.fw-cycle tbody tr')).toHaveCount(2)
  await expect(page.locator('table.fw-cycle tbody tr').first().locator('a.fw-hit')).toHaveCount(6)
  await expect(page.locator('table.fw-kings tbody tr')).toHaveCount(3)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.locator('table.fw-kings tbody tr').nth(1).getByRole('button').click()
  await expect(page).toHaveURL(/\/frameworks\?k=asa/)
  await expect(page.locator('.fw-panel .type-tag.fw-good')).toBeVisible()
})

test('word pairs: the checks, the pairs, a pair turned round', async ({ page }) => {
  await page.goto('/binomials')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(2)
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('table.bn-table tbody tr')).toHaveCount(2)
  await page.getByRole('radio', { name: 'Found both ways' }).click()
  await expect(page.locator('table.bn-table tbody tr')).toHaveCount(1)
  await page.locator('table.bn-table tbody tr').first().getByRole('button').click()
  await expect(page).toHaveURL(/pair=2091%2B3701/)
  await expect(page.locator('.bn-panel li.hit')).toHaveCount(2)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('sums: the checks, a list opened, the parallels filtered', async ({ page }) => {
  await page.goto('/sums')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(5) // three checks, two lists as known
  await expect(page.locator('table.sm-table tbody tr')).toHaveCount(2)
  await expect(page.locator('table.sm-table tbody tr.sm-off')).toHaveCount(1)
  await page.getByRole('button', { name: /The returnees \(Ezra\)/ }).click()
  await expect(page).toHaveURL(/list=ezra2/)
  await expect(page.locator('.sm-panel li.hit')).toHaveCount(3)
  await expect(page.locator('li.sm-parallel')).toHaveCount(2)
  await page.getByRole('radio', { name: 'One step apart' }).click()
  await expect(page).toHaveURL(/step=yes/)
  await expect(page.locator('li.sm-parallel')).toHaveCount(1)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('rabbinic reception: the checks, who cites a verse, the reader’s counts and the dossier', async ({ page }) => {
  await page.goto('/reception')
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(1)
  await expect(page.locator('rect.rc-cell')).not.toHaveCount(0)
  await page.locator('.rc-verses a').first().click()
  await expect(page).toHaveURL(/\/reception\?unit=v%3A0/)
  const cite = page.getByRole('link', { name: /משנה ברכות א:ג/ })
  await expect(cite).toHaveAttribute('href', 'https://www.sefaria.org/Mishnah_Berakhot.1.3?lang=he')
  await page.getByRole('link', { name: 'Read with its citations' }).click()
  await expect(page.locator('.reader-text .rc-total').first()).toHaveText('3')
  await page.goto('/genesis/1/1?found=all')
  await expect(page.locator('.dossier-chip').filter({ hasText: 'rabbinic citations' })).toHaveAttribute('href', '/en/reception?unit=v%3A0')
})

test('source finder: an example searched, a pasted text, the limit', async ({ page }) => {
  await page.goto('/source')
  await page.getByRole('button', { name: 'The priestly blessing' }).click()
  await expect(page).toHaveURL(/\/source\?example=priestly/)
  await expect(page.getByLabel('Hebrew text')).toHaveValue(/יברכך/)
  // the fixture's six verses hold no priestly blessing
  await expect(page.getByText('No phrase of the Bible was found in this text.')).toBeVisible()
  await page.getByLabel('Hebrew text').fill('א'.repeat(5001))
  await expect(page.getByRole('button', { name: 'Find the sources' })).toBeDisabled()
})

test('other witnesses: the checks, a plus compared word by word, the reader’s counts and the dossier', async ({ page }) => {
  await page.goto('/witnesses')
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(1)
  await expect(page.locator('.dv-verdict.holds')).toHaveCount(1)
  await page.locator('.wt-pluses a').first().click()
  await expect(page).toHaveURL(/\/witnesses\?unit=v%3A1/)
  const sp = page.locator('.wt-verse .wt-text').first()
  await expect(sp.locator('.wt-added')).toHaveCount(4)
  await page.getByRole('link', { name: 'Read with the witnesses' }).click()
  await expect(page.locator('.reader-text .wt-total').first()).toHaveText('ש 0')
  await page.goto('/genesis/1?found=all')
  await expect(page.locator('.dossier-chip').filter({ hasText: 'other witnesses' })).toHaveAttribute('href', '/en/witnesses?unit=c%3A0%3A1')
})

test('vocabulary: the checks, the novelty chart, a lemma’s first use', async ({ page }) => {
  await page.goto('/vocabulary')
  await expect(page.locator('.dv-verdict.fails')).toHaveCount(2)
  await expect(page.locator('svg.vc-chart g.vc-row')).toHaveCount(2)
  await page.locator('svg.vc-chart g.vc-row').nth(1).hover()
  await expect(page.locator('.vc-readout')).toContainText('9 new lemmas')
  await expect(page.locator('table.vc-table tbody tr')).toHaveCount(2)
  await page.goto('/lemma/7225')
  await expect(page.locator('.conc-first')).toContainText('found once in the Bible')
  await page.locator('.conc-first a').click()
  await expect(page).toHaveURL(/\/genesis\/1\/1/)
})

test('a guided tour from the start page, step by step, and a term explained on Findings', async ({ page }) => {
  await page.goto('/browse')
  await page.getByRole('link', { name: 'Start: Counting and dating' }).click()
  await expect(page).toHaveURL(/\/chronology\?tour=numbers&step=1/)
  await expect(page.locator('.tour-bar')).toContainText('step 1 of 4')
  await page.locator('.tour-bar').getByRole('button', { name: 'Next' }).click()
  await expect(page).toHaveURL(/\/sums\?list=ezra2&tour=numbers&step=2/)
  await expect(page.locator('.tour-bar-caption')).toContainText('Ezra lists the families')
  await page.locator('.tour-bar').getByRole('button', { name: 'Leave the tour' }).click()
  await expect(page).toHaveURL(/\/sums\?list=ezra2$/)
  await expect(page.locator('.tour-bar')).toHaveCount(0)
  await page.goto('/findings')
  const term = page.locator('.findings-page .term-button').first()
  await term.focus()
  await expect(page.locator('.findings-page .term-tip.open')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.findings-page .term-tip.open')).toHaveCount(0)
})

test('synopses: two chains joined into three columns, marked against a chosen one', async ({ page }) => {
  await page.goto('/synopses')
  await page.locator('.synopses-table a').first().click()
  await expect(page).toHaveURL(/\/synopses\/1$/)
  await expect(page.locator('.syn-row')).toHaveCount(3)
  await expect(page.locator('.syn-row').nth(1).locator('.syn-cell:not(.empty)')).toHaveCount(3)
  await expect(page.locator('.syn-cell.base')).toHaveCount(3)
  await page.getByLabel('Mark against').selectOption('1')
  await expect(page).toHaveURL(/base=1/)
  await expect(page.locator('.syn-cell.base')).toHaveCount(2)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('compare: the words of a hovered pair linked in meaning', async ({ page }) => {
  await page.goto('/compare?a=genesis.1.1&b=genesis.1.2&marks=meaning')
  await page.locator('.column').first().locator('.align-row').first().hover()
  await expect(page.locator('.align-chip').first()).toBeVisible()
  await expect(page.locator('.column').first().locator('.align-row .w-shared').first()).toBeVisible()
  await page.locator('.align-chip').first().hover()
  await expect(page.locator('.column').first().locator('.align-row .w-focus')).toHaveCount(1)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('workbench: a set built from the form, its contrast, a broken pattern item, and a check', async ({ page }) => {
  await page.goto('/workbench')
  await expect(page.getByText(/Build set A to begin/)).toBeVisible()
  const add = page.getByRole('form', { name: 'Add to the set: Set A' })
  await add.getByLabel('Add to the set').selectOption('chapters')
  await add.getByLabel('From chapter').fill('1')
  await add.getByRole('button', { name: 'Add' }).click()
  await expect(page).toHaveURL(/a=chapters%3A0%3A1/)
  // only ראשית reaches 5 words over both sets, and it is commoner in the rest
  await expect(page.getByRole('region', { name: 'Commoner in B' }).getByRole('link', { name: 'ראשית' })).toBeVisible()
  await expect(page.getByText('Nothing scored on this side.')).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await page.goto('/workbench?a=book%3A0&b=pattern%3A%5Blemma%3D430')
  await expect(page.getByRole('alert')).toContainText('Set B: The pattern')
  await page.getByRole('radio', { name: 'Check a pattern' }).click()
  await page.getByRole('textbox', { name: 'Pattern search query' }).fill('[lemma=430]')
  await page.getByRole('button', { name: 'Check' }).click()
  await expect(page.getByText(/Write a pattern and build a set/)).toBeVisible()
})

test('a chapter that starts in running text links to its place on the Divisions page', async ({ page }) => {
  await page.goto('/genesis/2?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: 'a chapter start inside running text' }).click()
  await expect(page).toHaveURL(/\/divisions\?book=0&unit=c%3A0%3A2/)
  await expect(page.locator('.gap-item')).toHaveCount(1)
  await expect(page.locator('.gap-item .gap-verses .he')).toHaveCount(2)
  await expect(page.getByRole('img', { name: /The score of every boundary/ })).toBeVisible()
})

test('a verse with a ketiv / qere links to it, and the parallel that writes the qere', async ({ page }) => {
  await page.goto('/genesis/2/2?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '1 word written one way and read another' }).click()
  await expect(page).toHaveURL(/\/ketiv\?unit=v%3A4/)
  await expect(page.locator('.kq-item')).toHaveCount(1)
  await expect(page.locator('.kq-item .w-focus')).toHaveCount(1)
  await page.locator('.kq-item').getByRole('link', { name: /writes .*: the qere/ }).click()
  await expect(page).toHaveURL(/\/exodus\/1\/1/)
})

test('a verse that is cited links to the citation and its source', async ({ page }) => {
  await page.goto('/genesis/1/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '1 explicit citation' }).click()
  await expect(page).toHaveURL(/\/citations\?unit=v%3A0/)
  await expect(page.locator('.cite-item')).toHaveCount(1)
  await expect(page.locator('.cite-item .cite-source .he')).toHaveCount(1)
  await page.locator('.cite-item').getByRole('link', { name: 'Compare' }).click()
  await expect(page).toHaveURL(/\/compare\?/)
})

test('a verse in a chapter echoed by another book links to its directed echoes', async ({ page }) => {
  await page.goto('/exodus/1/1?found=all')
  const bar = page.getByRole('navigation', { name: 'What the analyses found here' })
  await bar.getByRole('link', { name: '2 directed echoes with other books' }).click()
  await expect(page).toHaveURL(/\/network\?view=directions&unit=v%3A5/)
  await expect(page.locator('.echo-item')).toHaveCount(2)
  await expect(page.locator('.echo-item').filter({ hasText: 'against the canon order' })).toHaveCount(1)
  await page.locator('.echo-item').first().getByRole('link', { name: 'Compare' }).click()
  await expect(page).toHaveURL(/\/compare\?/)
})

for (const locale of ['en', 'he'] as const) {
  test(`Ctrl+K jumps to a passage, a word, a place or a page (${locale})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
    await page.goto('/map')
    await expect(page.locator('main h1').first()).toBeVisible() // the Hebrew loads before the first render
    await page.keyboard.press('Control+k')
    // the jump box's own field: a page may have comboboxes of its own (the unit page's Top k)
    const box = page.getByRole('dialog').getByRole('combobox')
    await expect(box).toBeFocused()
    await box.fill('Gen 1:2')
    await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await box.press('Enter')
    await expect(page).toHaveURL(/\/genesis\/1\/2$/)
    await page.keyboard.press('Control+k')
    await box.fill('ראשית')
    await page.getByRole('option', { name: /ראשית.*7225/ }).click()
    await expect(page).toHaveURL(/\/lemma\/7225$/)
    // a place named by its name opens the map at it
    await page.keyboard.press('Control+k')
    await box.fill('אמר')
    await expect(page.getByRole('option').first()).toContainText(locale === 'en' ? 'Town' : 'עיר')
    await box.press('Enter')
    await expect(page).toHaveURL(/\/places\?p=1$/)
    await expect(page.locator('.geo-pt.selected')).toHaveCount(1)
    await page.keyboard.press('Control+k')
    await box.fill(locale === 'en' ? 'netw' : 'רשת')
    await box.press('Enter')
    await expect(page).toHaveURL(/\/network$/)
  })
}

test('an arc across the canon opens its chain from the keyboard', async ({ page }) => {
  await page.goto('/sequences?view=arcs&q=all')
  const arcs = page.locator('.arc-diagram a.arc')
  await expect(arcs).toHaveCount(2)
  const first = page.getByRole('link', { name: /^v:0–1 ↔ v:3–4/ })
  await first.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/sequences\/1$/)
})

test('the start page leads to the findings, and each finding to its evidence', async ({ page }) => {
  await page.goto('/browse')
  await page.getByRole('link', { name: /What the analyses found/ }).click()
  await expect(page).toHaveURL(/\/findings$/)
  const leads = page.getByRole('region', { name: 'Leads, not findings' })
  await expect(leads.locator('.finding')).toHaveCount(1)
  await leads.getByRole('link', { name: 'Rare words over a few verses: Phrases' }).click()
  await expect(page).toHaveURL(/\/phrases\?view=spread$/)
})

// the two tests that write to the server's one labels file, one after the other: the queue's one
// pair is the pair the first labels, and each expects the file empty when it starts
test.describe('labels', () => {
  test.describe.configure({ mode: 'serial' })

  test('a pair is labelled from a list of similar verses and shows on the Labels page', async ({ page }, info) => {
    // it writes to the server's one labels file: run once, not on every device at the same time
    test.skip(info.project.name !== 'desktop')
    await page.goto('/genesis/1/1')
    const first = page.locator('.hit').first()
    const real = first.getByRole('button', { name: 'Real' })
    await real.click()
    await expect(real).toHaveAttribute('aria-pressed', 'true')
    await page.goto('/labels')
    await expect(page.locator('.labels-list > li')).toHaveCount(1)
    // the list with a label in it (the page-by-page check sees it empty)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await page.locator('.labels-list').getByRole('button', { name: 'Real' }).click() // clear it again
    await expect(page.locator('.labels-list > li')).toHaveCount(0)
    // cleared: the toaster offers it back, after its row has gone (M177)
    const toast = page.getByRole('region', { name: 'Saved and removed' })
    await expect(toast).toContainText('Label removed')
    await toast.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator('.labels-list > li')).toHaveCount(1)
    await expect(toast).not.toContainText('Label removed')
    // a note on the pair: the box does not change when it is saved, so the toaster says so
    const note = page.locator('.labels-list').getByRole('textbox', { name: 'Note' })
    await note.fill('the same opening')
    await note.blur()
    await expect(toast).toContainText('Note saved')
    await page.reload()
    await expect(page.locator('.labels-list').getByRole('textbox', { name: 'Note' })).toHaveValue('the same opening')
    await page.locator('.labels-list').getByRole('button', { name: 'Real' }).click() // and clear it for the next test
    await expect(page.locator('.labels-list > li')).toHaveCount(0)
    await expect(toast).toContainText('Label removed')
  })

  test('a pair is judged from the label queue and leaves it', async ({ page }, info) => {
    // it writes to the server's one labels file: run once, not on every device at the same time
    test.skip(info.project.name !== 'desktop')
    await page.goto('/labels')
    await page.getByRole('radio', { name: 'What to judge next' }).click()
    await expect(page).toHaveURL(/\/labels\?tab=queue$/)
    // the fixture's one discovery between two train-book verses
    const items = page.locator('.queue-list > li')
    await expect(items).toHaveCount(1)
    await expect(page.getByText('1 pair to judge · 0 of 1 judged')).toBeVisible()
    // the fixture's made-up `bsim llm-triage` run: a suggestion, never a label
    await expect(items.locator('.queue-suggestion')).toContainText('Claude suggests: Not (p 0.20, shared formula).')
    await expect(items.getByRole('button', { name: 'Not' })).toHaveAttribute('aria-pressed', 'false')
    // the button shows the label at once; the queue asked again before the server has written it
    // would still hold the pair (seen in a full run under load), so wait for the write
    const written = page.waitForResponse((r) => r.url().endsWith('/api/labels') && r.request().method() === 'PUT')
    await items.getByRole('button', { name: 'Not' }).click()
    await expect(items.getByRole('button', { name: 'Not' })).toHaveAttribute('aria-pressed', 'true')
    expect((await written).ok()).toBe(true)
    await page.getByRole('button', { name: 'Next pairs' }).click()
    await expect(page.getByText('Nothing left to judge here.')).toBeVisible()
    await page.getByRole('radio', { name: 'Your labels' }).click()
    await expect(page.locator('.labels-list > li')).toHaveCount(1)
    await expect(page.locator('.labels-list')).toContainText('judged in the queue')
    await page.locator('.labels-list').getByRole('button', { name: 'Not' }).click() // clear it again
    await expect(page.locator('.labels-list > li')).toHaveCount(0)
  })
})

test('a verse is kept with a note and a collection, and shows in the notebook', async ({ page }, info) => {
  // it writes to the server's one labels file: run once, not on every device at the same time
  test.skip(info.project.name !== 'desktop')
  await page.goto('/genesis/1/2')
  const panel = page.getByRole('region', { name: 'Notebook' })
  await panel.getByRole('button', { name: /Keep in notebook/ }).click()
  await expect(panel.getByText('In your notebook')).toBeVisible()
  // the note saves itself a moment after the writing stops (M177): no button, and it is there after a reload
  await panel.getByPlaceholder('Your note (plain text)').fill('ויאמר: the second time')
  await expect(panel.getByText('Not saved yet')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Save note' })).toHaveCount(0)
  await expect(panel.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(panel.getByPlaceholder('Your note (plain text)')).toHaveValue('ויאמר: the second time')
  await panel.getByRole('combobox', { name: 'Add to a collection…' }).selectOption('__new__')
  await panel.getByRole('textbox', { name: 'Name of the new collection' }).fill('Speeches')
  await panel.getByRole('button', { name: 'Create and add' }).click()
  await expect(panel.getByRole('button', { name: 'Take it out of “Speeches”' })).toBeVisible()
  // taken out of the collection, and put back from the toaster (M177)
  await panel.getByRole('button', { name: 'Take it out of “Speeches”' }).click()
  const toast = page.getByRole('region', { name: 'Saved and removed' })
  await expect(toast).toContainText('Taken out of “Speeches”')
  await expect(panel.getByRole('button', { name: 'Take it out of “Speeches”' })).toHaveCount(0)
  const withToast = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(withToast.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(panel.getByRole('button', { name: 'Take it out of “Speeches”' })).toBeVisible()
  await expect(toast).not.toContainText('Taken out')
  await panel.getByRole('link', { name: 'Open the notebook' }).click()
  await expect(page).toHaveURL(/\/notebook$/)
  await expect(page.locator('.notebook-entry')).toHaveCount(1)
  await expect(page.locator('.notebook-entry textarea')).toHaveValue('ויאמר: the second time')
  // the words searched for are in the address, and still there after a reload (M177)
  await page.getByRole('searchbox', { name: 'Search your notes' }).fill('no such word')
  await expect(page).toHaveURL(/\/notebook\?f=no\+such\+word$/)
  await expect(page.getByText('No entry matches.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search your notes' })).toHaveValue('no such word')
  await expect(page.getByText('No entry matches.')).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search your notes' }).fill('')
  await expect(page).toHaveURL(/\/notebook$/)
  await expect(page.locator('.notebook-entry')).toHaveCount(1)
  await page.getByRole('button', { name: 'Speeches (1)' }).click()
  await expect(page).toHaveURL(/\/notebook\?c=\d+$/)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  // the study page (M162): one HTML file of what is shown, the verse and the note in it
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a study page' }).click()])
  expect(file.suggestedFilename()).toMatch(/^notebook-\d+-\d{4}-\d{2}-\d{2}\.html$/)
  const html = readFileSync(await file.path(), 'utf8')
  expect(html).toContain('<title>Notebook: Speeches</title>')
  expect(html).toContain('ויאמר: the second time')
  expect(html).toMatch(/href="http:\/\/127\.0\.0\.1:\d+\/genesis\/1\/2"/)
  // printed: the note as text, the editors and the controls left out
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.nb-print-note')).toHaveText('ויאמר: the second time')
  await expect(page.locator('.notebook-entry textarea')).toBeHidden()
  await expect(page.locator('.nb-collections-bar')).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  await expect(page.locator('.nb-print-note')).toBeHidden()
  // clean up: the collection, then the entry
  await page.getByRole('button', { name: 'Delete collection' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No collections yet.')).toBeVisible()
  await page.locator('.notebook-entry').getByRole('button', { name: 'Remove from notebook' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText(/Nothing kept yet/)).toBeVisible()
})

// one test a page, so they spread over the workers and a failure names its page
for (const path of PAGES) {
  test(`in Hebrew, right to left and clean: ${path}`, async ({ page }) => {
    const errors = collectErrors(page)
    await page.addInitScript(() => localStorage.setItem('bsim.locale', 'he'))
    await loads(page, path)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    expect(errors).toEqual([])
  })
}

for (const locale of ['en', 'he'] as const) {
  for (const path of PAGES) {
    test(`no serious accessibility violations (${locale}): ${path}`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, path)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id} (${v.nodes.length})`)).toEqual([])
    })
  }
}

for (const locale of ['en', 'he'] as const) {
  test(`Claude's note on a discovery, a suggestion in Hebrew (${locale})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
    // the fixture's made-up `bsim llm-notes` run: the fused discovery v:0 / v:3
    await page.goto('/discoveries?mode=fused')
    const note = page.locator('.disc .queue-suggestion')
    await expect(note).toHaveCount(1)
    await expect(note).toContainText(locale === 'en' ? 'Claude suggests: Real (p 0.70, shared phrase).' : 'Claude מציע:')
    await expect(note.locator('[lang="he"]')).toHaveText('שתיהן פותחות בראשית')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  })
}

for (const locale of ['en', 'he'] as const) {
  test(`how often an analysis is right, by Claude's reading (${locale})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
    // the fixture's two made-up `bsim llm-audit` runs (§16.86, D147)
    await page.goto('/etiologies')
    const note = page.locator('.precision-note[data-detector="etiologies"]')
    await expect(note.locator('summary')).toContainText(locale === 'en' ? '63% right [0.49, 0.75] of what this page lists' : '63% נכונים')
    await note.locator('summary').click()
    await expect(note.locator('li')).toHaveCount(3)
    await page.goto('/findings')
    const table = page.locator('.precision-table')
    await expect(table.locator('tbody tr')).toHaveCount(2)
    await expect(table.getByRole('link', { name: locale === 'en' ? 'Naming etiologies' : 'מדרשי שמות' })).toHaveAttribute('href', locale === 'en' ? '/en/etiologies' : '/etiologies')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  })
}

test("a verse's neighbourhood: from its page, a kind switched off, another verse in the middle", async ({ page }) => {
  await page.goto('/genesis/1/1')
  await page.getByRole('link', { name: 'Its neighbourhood as a graph' }).click()
  await expect(page).toHaveURL(/\/neighbourhood\/genesis\/1\/1$/)
  await expect(page.locator('.nbh-node.centre')).toHaveCount(1)
  const nodes = await page.locator('.nbh-graph circle').count()
  expect(nodes).toBeGreaterThan(1)
  const edges = await page.locator('.nbh-edge').count()
  // a click, not uncheck(): the box follows the address, a moment after the click on a slow machine
  await page.getByRole('checkbox', { name: 'Only on the combined list' }).click()
  await expect(page).toHaveURL(/off=fused/)
  await expect(page.getByRole('checkbox', { name: 'Only on the combined list' })).not.toBeChecked()
  expect(await page.locator('.nbh-edge').count()).toBeLessThanOrEqual(edges)
  // v:5 has hits of its own (v:3's are all its neighbours, left out)
  await page.getByRole('row', { name: /^v:5/ }).getByRole('link', { name: 'Put in the middle' }).click()
  await expect(page).toHaveURL(/\/neighbourhood\/exodus\/1\/1\?off=fused$/)
  await expect(page.locator('.nbh-node.centre')).toHaveCount(1)
  await expect(page.getByRole('checkbox', { name: 'Only on the combined list' })).not.toBeChecked()
  await page.goto('/neighbourhood/genesis/2/1')
  await expect(page.getByText('Nothing is stored as like this passage.')).toBeVisible()
})

test('the main line: the claim, a pause, and its background marked in the reader', async ({ page }) => {
  await page.goto('/mainline')
  await expect(page.locator('.dv-verdict')).toHaveText('Not borne out')
  await expect(page.locator('.ml-pause')).toHaveCount(1)
  await page.getByRole('link', { name: 'read it with the layer' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=mainline$/)
  await expect(page.locator('.reader-text .ml-background').first()).toBeVisible()
})

test('the prophetic forms: the passages named in advance, a woe saying, its words boxed in the reader', async ({ page }) => {
  await page.goto('/prophetic')
  await expect(page.locator('.pf-known .dv-verdict')).toHaveText(['Not all found', 'Found'])
  await expect(page.locator('.pf-item')).toHaveCount(3)
  // five forms and "all": a dropdown, by the toolbar's rule (M174)
  await page.getByRole('combobox', { name: 'Form' }).selectOption('woe')
  await expect(page).toHaveURL(/\/prophetic\?form=woe$/)
  await expect(page.locator('.pf-item')).toHaveCount(1)
  await expect(page.locator('.pf-item .w-focus')).toHaveCount(2)
  await page.getByRole('link', { name: 'read it with the layer' }).click()
  await expect(page).toHaveURL(/\/read\/genesis\/1\?layers=prophetic$/)
  await expect(page.locator('.reader-text .pf')).toHaveCount(3)
})

test('the law codes: the known pairs, a pair side by side, the laws by code', async ({ page }) => {
  await page.goto('/laws')
  await expect(page.locator('.lw-known .dv-verdict')).toHaveText(['Found', 'Not found'])
  await expect(page.locator('.lw-pair')).toHaveCount(1)
  await page.locator('.lw-pair').getByRole('button', { name: 'side by side' }).click()
  await expect(page).toHaveURL(/\/laws\?pair=1$/)
  await expect(page.locator('.lw-side')).toHaveCount(2)
  await expect(page.locator('.lw-side .w-diff-substitution')).toHaveCount(1)
  await expect(page.locator('.lw-side .w-diff-added')).toHaveCount(1)
  await page.getByRole('radio', { name: 'Laws' }).click()
  await page.getByRole('combobox', { name: 'Code' }).selectOption('covenant')
  await expect(page).toHaveURL(/view=laws&code=covenant/)
  await expect(page.locator('.lw-law')).toHaveCount(1)
  await expect(page.locator('.lw-law')).toContainText('Apodictic')
})

test('the accents: the claim, the counts, the rare words, a verse by chant, and a word’s accents in the reader', async ({ page }) => {
  await page.goto('/teamim')
  await expect(page.locator('#tm-claim + p .dv-verdict')).toHaveText('Borne out')
  await expect(page.getByText('1 of 2 as counted.')).toBeVisible()
  await expect(page.locator('.tm-known li')).toHaveCount(2)
  await expect(page.locator('.tm-known li').nth(1)).toContainText('Listed, not found here: B0 1:0, B0 1:1.')
  await expect(page.locator('table.tm-scores tbody tr')).toHaveCount(2)
  // the one rare accent's one word, and its accent book by book
  const rare = page.locator('#tm-rare').locator('xpath=..')
  await expect(rare.locator('tbody tr')).toHaveCount(1)
  await expect(rare.locator('tbody tr')).toContainText('Shalshelet')
  await page.getByRole('button', { name: 'Silluq · Prose books book by book' }).click()
  await expect(page).toHaveURL(/\/teamim\?accent=prose%3Asilluq$/)
  await expect(page.locator('.tm-detail tbody tr')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.tm-detail tbody tr')).toHaveCount(2)
  // the commonest chant leads to its first verse's neighbours by chant
  await page.locator('table.tm-common tbody tr').first().getByRole('link').click()
  await expect(page).toHaveURL(/\/genesis\/1\/2\?mode=teamim$/)
  await expect(page.getByRole('radio', { name: 'Chant' })).toBeChecked()
  await page.goto('/genesis/1/1?mode=teamim')
  await expect(page.locator('.hits .hit')).toHaveCount(2) // the neighbouring verses are hidden, as in every mode
  // a chapter has no list by chant: the mode is not offered, and the address falls back
  await page.goto('/genesis/1?mode=teamim')
  await expect(page.getByRole('radio', { name: 'Fused' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Chant' })).toHaveCount(0)
  // the reader's word panel names the word's accent
  await page.goto('/read/genesis/1')
  await page.locator('.reader-text [data-word]').nth(3).click()
  await expect(page.locator('.word-accents')).toHaveText('Accents Silluq')
  await page.locator('.word-accents a').click()
  await expect(page).toHaveURL(/\/teamim$/)
})

test('spelling: the claim, the known answers, a word’s spellings, and the line on its concordance page', async ({ page }) => {
  await page.goto('/spelling')
  await expect(page.locator('#spl-claim + p .dv-verdict')).toHaveText('Borne out')
  await expect(page.getByText('1 of 2 as expected.')).toBeVisible()
  await expect(page.locator('.spl-known li')).toHaveCount(2)
  await expect(page.getByText(/Chronicles has the fuller one in 21 of the 25/)).toBeVisible()
  await expect(page.locator('table.spl-words tbody tr')).toHaveCount(2)
  await page.getByRole('button', { name: 'The spellings of ראשת / ראשית' }).click()
  await expect(page).toHaveURL(/\/spelling\?lemma=7225$/)
  const detail = page.locator('.spl-detail')
  await expect(detail.locator('table').first().locator('tbody tr')).toHaveCount(2)
  await expect(detail.locator('table').first()).toContainText('defective')
  await page.reload()
  await expect(detail.locator('table').nth(1).locator('tbody tr')).toHaveCount(2)
  // a spelling finds its word
  await page.getByRole('searchbox', { name: 'A spelling' }).fill('אלהים')
  await page.getByRole('button', { name: 'Find' }).click()
  await expect(page.locator('table.spl-words tbody tr')).toHaveCount(1)
  // the concordance page says the word is written two ways, and leads back
  await page.goto('/lemma/7225')
  await expect(page.locator('.conc-spelling')).toContainText('Written two ways:')
  await page.locator('.conc-spelling a').click()
  await expect(page).toHaveURL(/\/spelling\?lemma=7225$/)
})

test('verses cited together: the claim, the known pairs, a lead with its sources, and the way in from a hit', async ({ page }) => {
  await page.goto('/cocited')
  await expect(page.locator('#cc-claim + p .dv-verdict')).toHaveText('Borne out')
  await expect(page.getByText('1 of 2 found.')).toBeVisible()
  await expect(page.locator('.cc-known li')).toHaveCount(2)
  await expect(page.getByRole('rowheader', { name: 'Fused' })).toBeVisible()
  await expect(page.locator('.cc-pair')).toHaveCount(3)
  await expect(page.locator('.cc-pair').first()).toContainText('named in advance (Mishnah Yoma 8:9)')
  // the leads: cited together twice, in neither verse's list
  await page.getByRole('radio', { name: 'Twice or more' }).click()
  await page.getByRole('radio', { name: 'No', exact: true }).click()
  await expect(page).toHaveURL(/\/cocited\?least=2&fused=out$/)
  await expect(page.locator('.cc-pair')).toHaveCount(1)
  await expect(page.locator('.cc-pair .cc-lead')).toHaveText('not on the combined list')
  await expect(page.locator('.cc-pair .cc-sources a')).toHaveText(['בבלי ברכות ב ע״א', 'ירושלמי ברכות א:א'])
  await expect(page.locator('.cc-pair .cc-sources a').first()).toHaveAttribute('href', 'https://www.sefaria.org/Berakhot.2a.1?lang=he')
  await page.reload()
  await expect(page.locator('.cc-pair')).toHaveCount(1)
  // a hit of a verse's list that the rabbis cite with it leads to their pair
  await page.goto('/genesis/1/1')
  await page.locator('a.phrase-tag', { hasText: 'cited together · 2' }).click()
  await expect(page).toHaveURL(/\/cocited\?unit=v%3A3$/)
  await expect(page.locator('.unit-filter')).toBeVisible()
  await expect(page.locator('.cc-pair')).toHaveCount(1)
  // and the passage's findings name it among the parallels
  await page.goto('/exodus/1/1?found=all')
  await page.getByRole('link', { name: /2 pairs of verses the rabbis cite together/ }).click()
  await expect(page).toHaveURL(/\/cocited\?unit=v%3A5$/)
  await expect(page.locator('.cc-pair')).toHaveCount(2)
})

test('a selection is in the URL: a reload keeps it, Back undoes it', async ({ page }) => {
  await page.goto('/map')
  const first = page.locator('.cluster-legend button').first()
  await first.click()
  await expect(page).toHaveURL(/cluster=\d+/)
  await page.reload()
  await expect(page.locator('.cluster-legend button').first()).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page).not.toHaveURL(/cluster=/)
  await expect(page.locator('.cluster-legend button').first()).toHaveAttribute('aria-pressed', 'false')
})

test('the reader keeps the chosen word in the URL', async ({ page }) => {
  await page.goto('/read/genesis/1')
  await page.locator('.w-click').first().click()
  await expect(page).toHaveURL(/[?&]w=\d+%3A\d+|[?&]w=\d+:\d+/)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Word analysis' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('region', { name: 'Word analysis' })).toHaveCount(0)
})

test('a section opened by hand stays open in the URL', async ({ page }) => {
  await page.goto('/query')
  await page.locator('.query-help summary').click()
  await expect(page).toHaveURL(/open=help/)
  await page.reload()
  await expect(page.locator('.query-help')).toHaveAttribute('open', '')
})

test.describe('the offline app', () => {
  test.use({ serviceWorkers: 'allow' })

  test('a page opened before opens again offline, under the banner', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'desktop')
    const heading = page.getByRole('heading', { level: 1 })
    const banner = page.locator('.app-banner')
    await page.goto('/genesis/1/1')
    await expect(heading).toBeVisible()
    // installed, and in control of the page at once (clientsClaim)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 20_000 }).toBe(true)
    await expect(banner).toBeEmpty()
    await page.reload() // the page's answers, fetched under the worker, are kept
    await expect(heading).toBeVisible()
    const title = await heading.textContent()
    // every answer of the page, its lower panels' too: one still on its way when the connection
    // goes is not kept, and with three projects sharing the machine some are slow (M182)
    await expect(page.locator('p.status[role="status"], .list-placeholder')).toHaveCount(0)
    await page.waitForLoadState('networkidle')

    await context.setOffline(true)
    await page.reload()
    await expect(banner).toContainText("You're offline")
    await expect(heading).toHaveText(title!)
    await expect(page.locator('.status.error').first()).toBeHidden()
    // the shell opens anywhere; a page never opened waits for its answers
    await page.goto('/lemma/7225')
    await expect(banner).toContainText("You're offline")
    await expect(page.locator('.status.error')).toContainText('not opened before the connection went')
    await context.setOffline(false) // and it loads once the connection is back
    await expect(banner).toBeEmpty()
    await expect(heading).toBeVisible()
    await expect(page.locator('.status.error')).toHaveCount(0)
  })

  test('the manifest names the app, and its icons are there', async ({ request }) => {
    const r = await request.get('/manifest.webmanifest')
    expect(r.headers()['content-type']).toContain('application/manifest+json')
    const manifest = await r.json()
    expect(manifest.name).toBe('מקבילות בתנ״ך')
    expect(manifest.name_localized.en.value).toBe('Tanakh Similarity')
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true)
    expect((await request.get('/sw.js')).headers()['cache-control']).toBe('no-cache')
  })
})

// M167: the faults the UI/UX audit found
test.describe('the audit’s faults (M167)', () => {
  test('no table is left to the browser’s defaults', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    for (const path of ['/laws', '/cocited', '/spelling?lemma=7225', '/teamim', '/mainline', '/prophetic', '/reception', '/witnesses?unit=c%3A0%3A1', '/neighbourhood/genesis/1', '/language', '/findings']) {
      await loads(page, path)
      await expect(page.locator('main table').first()).toBeVisible()
      const bare = await page.evaluate(() =>
        [...document.querySelectorAll('main table')].filter((t) => getComputedStyle(t).borderCollapse !== 'collapse').map((t) => t.className || '(no class)'),
      )
      expect(bare, path).toEqual([])
    }
    // the precision table scrolls inside its own region on a narrow screen
    await expect(page.locator('.table-wrap > .precision-table')).toBeVisible()
  })

  test('the law pairs of one passage say so, with the way back to all of them', async ({ page }) => {
    await loads(page, '/laws?unit=c%3A0%3A1')
    await expect(page.locator('.unit-filter')).toContainText('Only those touching')
    await page.getByRole('button', { name: 'Show all' }).click()
    await expect(page).toHaveURL(/\/laws$/)
    await expect(page.locator('.unit-filter')).toHaveCount(0)
  })

  test('a choice of a few is one tab stop, moved with the arrow keys', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await loads(page, '/laws')
    const strongest = page.getByRole('radio', { name: 'Strongest first' })
    const canon = page.getByRole('radio', { name: 'Canon order' })
    await strongest.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/order=canon/)
    await expect(canon).toBeFocused()
    await expect(canon).toHaveAttribute('aria-checked', 'true')
    await expect(strongest).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('ArrowLeft')
    await expect(page).not.toHaveURL(/order=canon/)
    await expect(strongest).toBeFocused()
  })

  test('the Hebrew top bar keeps a menu’s arrow on its label’s line', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await page.addInitScript(() => localStorage.setItem('bsim.locale', 'he'))
    await loads(page, '/')
    const heights = await page.evaluate(() => {
      const h = (el: Element) => Math.round(el.getBoundingClientRect().height)
      return { link: h(document.querySelector('#main-nav > a')!), menus: [...document.querySelectorAll('.nav-group-button')].map(h) }
    })
    expect(heights.menus).toEqual([heights.link, heights.link, heights.link])
  })

  test('the phone menu closes on Escape', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone')
    await loads(page, '/')
    const toggle = page.getByRole('button', { name: /Menu/ })
    await toggle.click()
    await expect(page.locator('#main-nav')).toHaveClass(/open/)
    await page.keyboard.press('Escape')
    await expect(page.locator('#main-nav')).not.toHaveClass(/open/)
    await expect(toggle).toBeFocused()
  })

  test.describe('in the dark theme', () => {
    test.use({ colorScheme: 'dark' })
    for (const locale of ['en', 'he'] as const) {
      test(`an error box passes axe (${locale})`, async ({ page }) => {
        await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
        await page.goto('/unit/v%3A999999')
        const box = page.locator('.status.error')
        await expect(box).toBeVisible()
        const results = await new AxeBuilder({ page }).include('.status.error').withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.map((v) => v.id)).toEqual([])
        // the token, not the light theme's red
        expect(await box.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(242, 139, 130)')
      })
    }
  })
})

// D172: Hebrew unless the viewer chose English, and the switch in the bar itself
test.describe('the interface language of a first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('is Hebrew; the bar offers English, and the choice is kept', async ({ page }) => {
    await page.goto('/')
    const html = page.locator('html')
    await expect(page.locator('main h1').first()).toHaveText('התנ״ך, קורא את עצמו')
    await expect(html).toHaveAttribute('lang', 'he')
    await expect(html).toHaveAttribute('dir', 'rtl')
    // nothing to open first, at any width
    const toEnglish = page.locator('.topbar').getByRole('button', { name: 'English', exact: true })
    await expect(toEnglish).toBeInViewport({ ratio: 1 })
    await toEnglish.click()
    await expect(html).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('main h1').first()).toHaveText('The Tanakh, read against itself')
    await page.reload()
    await expect(page.locator('main h1').first()).toHaveText('The Tanakh, read against itself')
    await expect(html).toHaveAttribute('lang', 'en')
    await page.locator('.topbar').getByRole('button', { name: 'עברית', exact: true }).click()
    await expect(page.locator('main h1').first()).toHaveText('התנ״ך, קורא את עצמו')
    await expect(html).toHaveAttribute('dir', 'rtl')
  })

  test('never starts in English while the Hebrew is on its way', async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>((r) => (release = r))
    await page.route(/\/assets\/he-[^/]+\.js$/, async (route) => {
      await held
      await route.continue()
    })
    const asked = page.waitForRequest(/\/assets\/he-[^/]+\.js$/)
    await page.goto('/', { waitUntil: 'commit' })
    await asked
    await page.waitForTimeout(300)
    await expect(page.locator('.topbar')).toHaveCount(0)
    release()
    await expect(page.locator('main h1').first()).toHaveText('התנ״ך, קורא את עצמו')
  })

  test('opens in English, left to right, if the Hebrew cannot be loaded', async ({ page }) => {
    await page.route(/\/assets\/he-[^/]+\.js$/, (route) => route.abort())
    await page.goto('/')
    await expect(page.locator('main h1').first()).toHaveText('The Tanakh, read against itself')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  })
})

// M168: the top bar in one row, the Display menu, the theme switch
test.describe('the Display menu and the theme (M168)', () => {
  // the lines the bar's visible parts sit on
  const rows = (page: Page) =>
    page.evaluate(() => {
      const boxes = [...document.querySelector('.topbar')!.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0)
      boxes.sort((a, b) => a.top - b.top)
      let n = 0
      let bottom = -Infinity
      for (const r of boxes) {
        if (r.top >= bottom) n++
        bottom = Math.max(bottom, r.bottom)
      }
      return n
    })
  const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const LIGHT = 'rgb(250, 246, 238)'
  const DARK = 'rgb(23, 20, 15)'

  for (const locale of ['en', 'he'] as const) {
    test(`the top bar is one row from 1280px (${locale})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop')
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      // 1280px, and the same window with a scrollbar's width taken from it
      for (const width of [1280, 1263]) {
        await page.setViewportSize({ width, height: 800 })
        await loads(page, '/')
        expect(await rows(page), `${width}px`).toBe(1)
      }
      // narrower, down to the phone menu: the pages on a second row, never a third
      for (const width of [1150, 1000, 905]) {
        await page.setViewportSize({ width, height: 800 })
        await loads(page, '/')
        expect(await rows(page), `${width}px`).toBeLessThanOrEqual(2)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `${width}px`).toBeLessThanOrEqual(1)
      }
    })

    test(`a phone's bar with the language in it (${locale})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'phone')
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/')
      // Hebrew on one row; English, with the site's name, on two
      expect(await rows(page)).toBe(locale === 'he' ? 1 : 2)
      await expect(page.locator('.lang-switch')).toHaveText(locale === 'he' ? /EN$/ : /עב$/)
      await expect(page.locator('.lang-full')).toBeHidden()
    })

    test(`the Display menu opens inside the window and passes axe in both themes (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/')
      const button = page.getByRole('button', { name: locale === 'he' ? /תצוגה/ : /Display/ })
      await button.click()
      const panel = page.locator('#display-panel')
      await expect(panel).toBeVisible()
      await expect(panel.getByRole('radiogroup')).toHaveCount(2)
      const box = (await panel.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
      for (const theme of locale === 'he' ? ['בהיר', 'כהה'] : ['Light', 'Dark']) {
        await panel.getByRole('radio', { name: theme }).click()
        const results = await new AxeBuilder({ page }).include('.topbar').withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.map((v) => v.id), theme).toEqual([])
      }
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      await expect(button).toBeFocused()
    })
  }

  test('a chosen theme is kept over a reload, whatever the system says', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await loads(page, '/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: /Display/ }).click()
    await page.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await background(page)).toBe(DARK)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await background(page)).toBe(DARK)
    await page.getByRole('button', { name: /Display/ }).click()
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
    // light on a dark system
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.getByRole('radio', { name: 'Light' }).click()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await background(page)).toBe(LIGHT)
  })

  test('on auto the theme follows the system as it changes', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await loads(page, '/')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await background(page)).toBe(DARK)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(await background(page)).toBe(LIGHT)
    await page.getByRole('button', { name: /Display/ }).click()
    await expect(page.getByRole('radio', { name: 'Auto' })).toBeChecked()
  })

  test('paper is light from a chosen dark theme', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bsim.theme', 'dark'))
    await loads(page, '/')
    expect(await background(page)).toBe(DARK)
    await page.emulateMedia({ media: 'print' })
    expect(await background(page)).toBe('rgb(255, 255, 255)')
  })
})

// M169: pinned pages, recent pages, the index of every page, the jump box before typing
test.describe('pinned and recent pages, the index of every page (M169)', () => {
  // the lines the bar's visible parts sit on
  const rows = (page: Page) =>
    page.evaluate(() => {
      const boxes = [...document.querySelector('.topbar')!.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0)
      boxes.sort((a, b) => a.top - b.top)
      let n = 0
      let bottom = -Infinity
      for (const r of boxes) {
        if (r.top >= bottom) n++
        bottom = Math.max(bottom, r.bottom)
      }
      return n
    })
  const start = (page: Page, locale: 'en' | 'he', pins: string[]) =>
    page.addInitScript(
      ([l, p]) => {
        localStorage.setItem('bsim.locale', l as string)
        if (!localStorage.getItem('bsim.pins')) localStorage.setItem('bsim.pins', JSON.stringify(p))
      },
      [locale, pins] as const,
    )

  for (const locale of ['en', 'he'] as const) {
    test(`the bar at its fullest, a pin and the pin button in it, is one row from 1280px (${locale})`, async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop')
      await start(page, locale, ['/map'])
      for (const width of [1280, 1263]) {
        await page.setViewportSize({ width, height: 800 })
        await loads(page, '/phrases')
        await expect(page.locator('.topbar > .pin-button')).toBeVisible()
        await expect(page.locator('#menu-pinned')).toHaveCount(1)
        expect(await rows(page), `${width}px`).toBe(1)
      }
      for (const width of [1150, 1000, 905]) {
        await page.setViewportSize({ width, height: 800 })
        await loads(page, '/phrases')
        expect(await rows(page), `${width}px`).toBeLessThanOrEqual(2)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `${width}px`).toBeLessThanOrEqual(1)
      }
    })

    test(`before typing, the jump box lists the pinned pages and what was opened last; "gen" finds Genesis (${locale})`, async ({ page }) => {
      await start(page, locale, ['/gematria'])
      await loads(page, '/genesis/1')
      await loads(page, '/map')
      await loads(page, '/search')
      await page.keyboard.press('Control+k')
      const box = page.getByRole('dialog').getByRole('combobox')
      await expect(box).toBeFocused()
      // the jump box's own options: a page may have a select's of its own
      const list = page.getByRole('dialog').getByRole('listbox')
      const options = list.getByRole('option')
      await expect(options.first()).toContainText(locale === 'en' ? 'Gematria' : 'גימטריה')
      await expect(options.first()).toHaveAttribute('aria-selected', 'true')
      await expect(list.getByRole('option', { name: 'c:0:1' })).toHaveCount(1) // the fixture's label of Genesis 1
      await expect(list.getByRole('option', { name: locale === 'en' ? /^Map/ : /^מפה/ })).toHaveCount(1)
      await expect(options.last()).toHaveText(locale === 'en' ? 'All pages' : 'כל העמודים')
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
      // a book by the start of its name
      await box.fill(locale === 'en' ? 'gen' : 'ברא')
      await list.getByRole('option', { name: locale === 'en' ? /^Genesis/ : /^בראשית/ }).click()
      await expect(page).toHaveURL(/\/browse\/0$/)
    })
  }

  test('a page pinned from the bar is in the Pinned menu from any page, and still there after a reload', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop') // a phone pins from the index (the next test)
    await loads(page, '/phrases')
    await expect(page.getByRole('button', { name: /^Pinned/ })).toHaveCount(0)
    const pin = page.getByRole('button', { name: 'Pin Phrases' })
    await pin.click()
    await expect(pin).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Pin Phrases' })).toHaveAttribute('aria-pressed', 'true')
    await loads(page, '/genesis/1/1')
    await expect(page.locator('.topbar > .pin-button')).toHaveCount(0) // a passage is not a page of the nav
    const menu = page.getByRole('button', { name: /^Pinned/ })
    await menu.click()
    for (const theme of ['Light', 'Dark']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t.toLowerCase()), theme)
      const results = await new AxeBuilder({ page }).include('.topbar').withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.map((v) => v.id), theme).toEqual([])
    }
    await page.locator('#menu-pinned').getByRole('link', { name: /Phrases/ }).click()
    await expect(page).toHaveURL(/\/phrases$/)
    // each menu ends with the link to every page
    await page.getByRole('button', { name: /^Parallels/ }).click()
    await page.locator('#menu-parallels').getByRole('link', { name: 'All pages' }).click()
    await expect(page).toHaveURL(/\/pages$/)
    await expect(page.getByRole('heading', { level: 1, name: 'All pages' })).toBeVisible()
  })

  test('the index of every page: a filter in the URL, a page pinned from its row', async ({ page }) => {
    await loads(page, '/pages')
    expect(await page.locator('.pages-row').count()).toBeGreaterThan(60)
    await page.getByRole('searchbox', { name: 'Filter' }).fill('gematria')
    await expect(page).toHaveURL(/\/pages\?q=gematria$/)
    await expect(page.locator('.pages-row')).toHaveCount(2)
    await page.getByRole('button', { name: 'Pin Gematria' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Pinned' })).toBeVisible()
    await page.reload()
    await expect(page.locator('.pages-row')).toHaveCount(3) // the two, and Gematria again under Pinned
    await expect(page.getByRole('button', { name: 'Pin Gematria' }).first()).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => localStorage.getItem('bsim.pins'))).toBe('["/gematria"]')
  })
})

// D173: the front page, and its clips
test.describe('the front page (D173)', () => {
  const clips = (page: Page) => page.locator('.clip video')
  /** The clips asked for so far (a poster is not a clip). */
  const asked = (page: Page) => {
    const urls: string[] = []
    page.on('request', (r) => /\.mp4$/.test(new URL(r.url()).pathname) && urls.push(r.url()))
    return urls
  }

  for (const locale of ['en', 'he'] as const) {
    test(`says what the site is and leads into it (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/')
      const start = page.locator('.front-start')
      await expect(start).toHaveText(locale === 'en' ? 'Start reading' : 'התחילו לקרוא')
      await expect(start).toBeInViewport()
      await expect(page.locator('.front-continue')).toHaveCount(0) // nothing read here yet
      await expect(page.locator('.front-feature')).toHaveCount(5)
      await expect(clips(page)).toHaveCount(5)
      // no menu entry is this page's
      await expect(page.locator('#main-nav [aria-current="page"]')).toHaveCount(0)
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), theme).toEqual([])
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
      await start.click()
      await expect(page).toHaveURL(/\/browse$/)
      await expect(page.locator('main h1').first()).toHaveText(locale === 'en' ? 'Browse' : 'עיון')
      await page.locator('.brand').click()
      await expect(page).toHaveURL(locale === 'en' ? /\/en$/ : /\d\/$/)
    })
  }

  test('a reader who comes back has the passages read last, and the way to all of them', async ({ page }) => {
    await loads(page, '/genesis/1/2')
    await loads(page, '/read/genesis/1')
    await loads(page, '/')
    const line = page.getByRole('navigation', { name: 'Continue' })
    await expect(line.locator('.front-passage')).toHaveText(['c:0:1', 'v:1'])
    await expect(line.getByRole('link', { name: 'All recent passages' })).toHaveAttribute('href', '/en/browse')
    await line.locator('.front-passage').first().click()
    await expect(page).toHaveURL(/\/read\/genesis\/1$/)
  })

  test('a clip is asked for when it nears the window, plays there, and stops when told', async ({ page }) => {
    const urls = asked(page)
    await loads(page, '/')
    // Playwright's own Chromium (CI) plays no H.264: the page is the same, but for the picture moving
    const plays = await page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.640020"') !== '')
    await page.waitForLoadState('networkidle')
    const atFirst = new Set(urls).size
    expect(atFirst).toBeLessThan(3)
    const clip = page.locator('.clip').nth(3)
    await clip.locator('.clip-frame').scrollIntoViewIfNeeded()
    await clip.locator('.clip-frame').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect.poll(() => new Set(urls).size).toBeGreaterThan(atFirst)
    await expect(clip.locator('video')).toHaveAttribute('poster', /\.webp$/)
    test.skip(!plays, 'this browser has no H.264')
    const video = clip.locator('video')
    const time = () => video.evaluate((v: HTMLVideoElement) => v.currentTime)
    await expect.poll(time).toBeGreaterThan(0.2)
    await expect(clip.locator('.clip-steps li.on')).toHaveCount(1)
    await clip.getByRole('button', { name: /^Pause the clip/ }).click()
    await expect(clip.getByRole('button', { name: /^Play the clip/ })).toBeVisible()
    const stopped = await time()
    await page.waitForTimeout(400)
    expect(await time()).toBe(stopped)
    // out of sight, the others stop by themselves
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => clips(page).evaluateAll((vs) => vs.filter((v) => !(v as HTMLVideoElement).paused).length)).toBeLessThan(2)
  })

  test('with less motion asked for, no clip loads until its button is pressed', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const urls = asked(page)
    await loads(page, '/')
    const clip = page.locator('.clip').nth(1)
    await clip.locator('.clip-frame').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect(clip.locator('video')).toHaveAttribute('poster', /\.webp$/)
    await page.waitForTimeout(400)
    expect(urls).toEqual([])
    await clip.getByRole('button', { name: /^Play the clip/ }).click()
    await expect.poll(() => urls.length).toBeGreaterThan(0)
  })
})

// M170: the start page
test.describe('the start page (M170)', () => {
  test('a first visit has the guided tours where the recent passages will be', async ({ page }) => {
    await loads(page, '/browse')
    await expect(page.locator('main h2')).toHaveText(['New here?', 'The books'])
    await expect(page.locator('.tour-card')).toHaveCount(4)
    await page.getByRole('link', { name: /^All pages/ }).click()
    await expect(page).toHaveURL(/\/pages$/)
  })

  for (const locale of ['en', 'he'] as const) {
    test(`from a cold start the passage read last is one click away (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/genesis/1/2')
      await loads(page, '/read/genesis/1')
      await loads(page, '/map')
      // a cold start: the address typed again
      await loads(page, '/browse')
      await expect(page.locator('main h2')).toHaveText(locale === 'en' ? ['Continue', 'The books'] : ['המשיכו מכאן', 'הספרים'])
      const cards = page.locator('.start-passages a')
      await expect(cards).toHaveCount(2)
      await expect(cards.first()).toContainText('c:0:1') // the fixture's label of Genesis 1
      await expect(cards.first()).toContainText(locale === 'en' ? 'in the reader' : 'בקורא')
      await expect(page.locator('.start-pages a')).toHaveText([locale === 'en' ? 'Map' : 'מפה'])
      // the tours are one line now
      await expect(page.locator('.tour-card')).toHaveCount(0)
      await expect(page.locator('.start-tours a').first()).toHaveAttribute('href', locale === 'en' ? '/en/tours' : '/tours')
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), theme).toEqual([])
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      await cards.first().click()
      await expect(page).toHaveURL(/\/read\/genesis\/1$/)
    })
  }

  test('the jump field of the start page: a reference, a book, Escape', async ({ page }) => {
    await loads(page, '/browse')
    const field = page.locator('.jump-inline').getByRole('combobox')
    await expect(page.locator('.jump-pop')).toHaveCount(0)
    await field.fill('gen')
    const list = page.locator('.jump-pop').getByRole('listbox')
    await expect(list.getByRole('option').first()).toContainText('Genesis')
    const results = await new AxeBuilder({ page }).include('.jump-inline').withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
    await field.press('Escape')
    await expect(field).toHaveValue('')
    await expect(page.locator('.jump-pop')).toHaveCount(0)
    await field.fill('Gen 1:2')
    await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    await field.press('Enter')
    await expect(page).toHaveURL(/\/genesis\/1\/2$/)
    // Ctrl+K still opens the box over the start page, beside the field
    await page.goto('/browse')
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog').getByRole('combobox')).toBeFocused()
  })

  test('the notebook entries changed last are on the start page, each with the start of its note', async ({ page }) => {
    // the notebook answered here, not written on the server: other tests keep and count its entries
    const unit = (id: string) => ({ unit_id: id, unit_type: 'verse', label_en: id, label_he: id, book_id: 0, start_verse_id: 0, end_verse_id: 0, n_verses: 1, marker: null })
    const entry = (id: string, note: string, updated_at: string) => ({ unit: unit(id), note, collections: [], created_at: updated_at, updated_at, verse: null })
    await page.route('**/api/notebook', (route) =>
      route.fulfill({
        json: {
          writable: true,
          hidden: 0,
          collections: [],
          entries: [entry('v:0', 'an older note', '2026-11-01T08:00:00'), entry('v:2', 'the note changed last\nits second line', '2026-11-12T08:00:00')],
        },
      }),
    )
    await loads(page, '/browse')
    await expect(page.locator('.start-notes li')).toHaveText(['v:2the note changed last', 'v:0an older note'])
    const results = await new AxeBuilder({ page }).include('.start-page').withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await page.locator('.start-notes a').first().click()
    await expect(page).toHaveURL(/\/genesis\/1\/3$/)
  })
})

// M171: the reading flow
test.describe('the reading flow (M171)', () => {
  const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

  test('"Read with layers" from a verse opens its chapter at the verse, marked, and a layer keeps it', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 }) // short: the chapter scrolls
    await loads(page, '/genesis/1/2')
    await page.getByRole('link', { name: 'Read with layers' }).click()
    await expect(page).toHaveURL(/\/read\/genesis\/1#v1$/)
    const verse = page.locator('.reader-text li.at')
    await expect(verse).toHaveAttribute('id', 'v1')
    await expect(verse).toBeInViewport()
    await expect(page.locator('.reader-text li.at')).toHaveCount(1)
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
      const results = await new AxeBuilder({ page }).include('.reader-text').withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), theme).toEqual([])
    }
    await openLayers(page)
    await page.getByRole('button', { name: 'Rare words' }).click()
    await expect(page).toHaveURL(/layers=[^#]*rare[^#]*#v1$/)
    await expect(verse).toHaveAttribute('id', 'v1')
    // the address opened cold lands on the verse too
    await page.goto('/read/genesis/2/2')
    await expect(page).toHaveURL(/\/read\/genesis\/2#v4$/)
    await expect(page.locator('.reader-text li.at')).toHaveAttribute('id', 'v4')
  })

  test('a new page starts at the top; Back returns to the hit that was left, and a reload stays there', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 360 })
    await loads(page, '/genesis/1/1')
    const hit = page.locator('.hits .hit').last()
    await hit.scrollIntoViewIfNeeded()
    await expect.poll(() => scrollY(page)).toBeGreaterThan(100)
    await page.waitForTimeout(150) // the scroll is the entry's place once its event has run
    const left = await scrollY(page)
    await hit.locator('.hit-ref').click()
    await expect(page).toHaveURL(/\/(genesis\/1\/[23]|genesis\/2\/[12]|exodus\/1\/1)$/)
    await expect(page.locator('main h1').first()).not.toBeEmpty()
    await expect.poll(() => scrollY(page)).toBe(0)
    await page.goBack()
    await expect(page).toHaveURL(/\/genesis\/1\/1$/)
    // the hit is on screen again (the browser may move the window as the panels above it load)
    await expect(hit).toBeInViewport()
    expect(await scrollY(page)).toBeGreaterThanOrEqual(left - 4)
    await page.reload()
    await expect(page.locator('.hits .hit').last()).toBeInViewport()
    await page.goForward()
    await expect(page).toHaveURL(/\/(genesis\/1\/[23]|genesis\/2\/[12]|exodus\/1\/1)$/)
    await expect.poll(() => scrollY(page)).toBe(0)
  })

  test('a hit is read in the reader, and its reference and text are copied as the text display shows them', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'desktop') // the clipboard is read back once
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await loads(page, '/genesis/1/1')
    const hit = page.locator('.hits .hit').first()
    const target = (await hit.locator('.hit-ref').getAttribute('href'))!.replace('/en/', '')
    await expect(hit.getByRole('link', { name: 'Read' })).toHaveAttribute('href', `/en/read/${target}`)
    await hit.getByRole('button', { name: 'Copy reference' }).click()
    await expect(hit.getByRole('button', { name: 'Copied' })).toBeVisible()
    const reference = await page.evaluate(() => navigator.clipboard.readText())
    expect(reference).toMatch(/^v:\d+$/) // the fixture's label is the id
    await expect(hit.locator('.hit-ref')).toContainText(reference)
    // letters only: the copy follows the text display
    await page.getByRole('button', { name: /Display/ }).click()
    await page.getByRole('radio', { name: 'אותיות' }).click()
    await page.keyboard.press('Escape')
    await hit.getByRole('button', { name: 'Copy text' }).click()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toMatch(/^[\u05d0-\u05ea\u05be\u05c3\u05c0 ]+$/)
    // the unit's own heading has the two as well
    await expect(page.locator('.head-actions').getByRole('button')).toHaveCount(2)
    await hit.getByRole('link', { name: 'Read' }).click()
    await expect(page).toHaveURL(/\/read\/(genesis|exodus)\/\d+#v\d+$/)
  })

  for (const locale of ['en', 'he'] as const) {
    test(`a search result is read, kept and copied from its row (${locale})`, async ({ page }) => {
      // the notebook answered here, not written on the server: other tests keep and count its entries
      const entries: unknown[] = []
      await page.route('**/api/notebook', (route) => route.fulfill({ json: { writable: true, hidden: 0, collections: [], entries } }))
      await page.route('**/api/notebook/entries/**', (route) => {
        const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!)
        const entry = { unit: { unit_id: id, unit_type: 'verse', label_en: id, label_he: id, book_id: 0, start_verse_id: 0, end_verse_id: 0, n_verses: 1, marker: null }, note: '', collections: [], created_at: '', updated_at: '', verse: null }
        entries.push(entry)
        return route.fulfill({ json: entry })
      })
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/search?q=%D7%A8%D7%90%D7%A9%D7%99%D7%AA&mode=lexical')
      const row = page.locator('.hits .hit').first()
      await expect(row.locator('.hit-actions').getByRole('button')).toHaveCount(3) // keep, and the two copies
      const results = await new AxeBuilder({ page }).include('.hits').withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      await row.getByRole('button', { name: locale === 'en' ? /Keep in notebook/ : /שמירה במחברת/ }).click()
      await expect(row.getByRole('link', { name: locale === 'en' ? /In your notebook/ : /במחברת שלכם/ })).toBeVisible()
      await row.getByRole('link', { name: locale === 'en' ? 'Read' : 'קריאה', exact: true }).click()
      await expect(page).toHaveURL(/\/read\/(genesis|exodus)\/\d+#v\d+$/)
      await expect(page.locator('.reader-text li.at')).toHaveCount(1)
    })
  }

  test('the unit picker suggests as the reference is typed: a book completed, then its chapter', async ({ page }) => {
    await loads(page, '/compare')
    const field = page.getByRole('combobox', { name: /reference/ }).first()
    await field.fill('gen')
    const list = page.locator('.picker-suggest').first()
    await expect(list.getByRole('option')).toHaveText([/^Genesis/])
    const results = await new AxeBuilder({ page }).include('.picker').withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
    await field.press('ArrowDown')
    await field.press('Enter')
    await expect(field).toHaveValue('Genesis ')
    await field.pressSequentially('1')
    await expect(list.getByRole('option').first()).toHaveText('c:0:1') // the fixture's label of Genesis 1
    await field.press('ArrowDown')
    await field.press('Enter')
    await expect(page).toHaveURL(/[?&]a=genesis\.1$/)
  })
})

// M172: the unit page
test.describe('the unit page (M172)', () => {
  for (const locale of ['en', 'he'] as const) {
    test(`the findings read as groups, the rest behind "more" and the empty analyses folded (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/genesis/1')
      const families = page.locator('.dossier-family')
      await expect(families.first()).toBeVisible() // the dossier comes after the page
      expect(await families.count()).toBeGreaterThan(2)
      // the nav's own names, in its order
      const names = await families.locator('dt').allInnerTexts()
      const order = locale === 'en' ? ['Parallels', 'Poetry and form', 'Words and names', 'Letters and numbers', 'Narrative', 'Overview'] : ['מקבילות', 'שירה וצורה', 'מילים ושמות', 'אותיות ומספרים', 'סיפור', 'מבט־על']
      expect(names).toEqual(order.filter((n) => names.includes(n)))
      for (const n of await families.evaluateAll((fs) => fs.map((f) => f.querySelectorAll('.dossier-chip').length))) expect(n).toBeLessThanOrEqual(4)
      const before = await page.locator('.dossier-chip').count()
      await page.locator('.dossier-family button').first().click()
      await expect(page).toHaveURL(/found=all/)
      // polled: the address changes before the page has redrawn on a slow machine
      await expect.poll(() => page.locator('.dossier-chip').count()).toBeGreaterThan(before)
      await expect(page.locator('.dossier-family button')).toHaveCount(0)
      const rest = page.locator('details.dossier-rest')
      await expect(rest).not.toHaveAttribute('open', '')
      await rest.locator('summary').click()
      await expect(page).toHaveURL(/open=nothing/)
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
        const results = await new AxeBuilder({ page }).include('.dossier').include('.section-strip').withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.map((v) => v.id), theme).toEqual([])
      }
    })
  }

  test('the section strip sticks under the bar, marks the section in view, and the similar chapters are one click from the top', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop') // on a phone the strip is a plain row at the head of the page
    await page.setViewportSize({ width: 1280, height: 420 }) // short: the page scrolls
    await loads(page, '/genesis/1')
    const strip = page.getByRole('navigation', { name: 'On this page' })
    await expect(strip.getByRole('link').first()).toHaveText('Text')
    await expect(strip.locator('a[aria-current]')).toHaveCount(1)
    await strip.getByRole('link', { name: 'Similar chapters' }).click()
    const head = page.locator('#unit-similar h2')
    await expect(head).toBeInViewport()
    await expect(page.locator('#unit-similar')).toBeFocused()
    await expect(strip.locator('a[aria-current]')).toHaveText('Similar chapters')
    await expect(page).toHaveURL(/\/genesis\/1$/) // a jump is not an address
    // the strip is right under the bar, the heading right under the strip
    const at = await page.evaluate(() => ({
      bar: document.querySelector('.topbar')!.getBoundingClientRect().bottom,
      strip: document.querySelector('.section-strip')!.getBoundingClientRect(),
      head: document.querySelector('#unit-similar')!.getBoundingClientRect().top,
    }))
    expect(Math.abs(at.strip.top - at.bar)).toBeLessThanOrEqual(1)
    expect(at.head).toBeGreaterThanOrEqual(at.strip.bottom - 1)
    await strip.getByRole('link', { name: 'Text' }).click()
    await expect(strip.locator('a[aria-current]')).toHaveText('Text')
  })

  test('the list’s controls: the filters behind one button, and Reset back to the list as it opens', async ({ page }) => {
    await loads(page, '/genesis/1/1')
    const bar = page.locator('.results-bar')
    await expect(bar.getByRole('button', { name: 'Reset' })).toHaveCount(0)
    const hide = bar.getByRole('button', { name: /^Filter/ })
    await expect(hide.locator('.filter-menu-count')).toHaveText('1') // a verse hides its neighbours
    await hide.click()
    const results = await new AxeBuilder({ page }).include('.results-head').withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
    const panel = page.locator('.filter-menu-panel')
    const box = (await panel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await panel.getByLabel('Hide same book').click()
    await expect(page).toHaveURL(/exclude=neighbors%2Cbook/)
    await expect(hide.locator('.filter-menu-count')).toHaveText('2')
    await panel.getByLabel('Where').selectOption('torah')
    await expect(page).toHaveURL(/in=torah/)
    await expect(page.getByText(/^\d+ of the \d+ closest passages match the filter\.$/)).toBeVisible()
    await panel.getByLabel('Closeness').selectOption('strong')
    await panel.getByLabel('Order').selectOption('canon')
    await expect(page).toHaveURL(/in=torah&close=strong&order=canon/)
    await expect(hide.locator('.filter-menu-count')).toHaveText('5')
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(hide).toBeFocused()
    await bar.getByRole('radio', { name: 'Lexical' }).click()
    await expect(page).toHaveURL(/mode=lexical/)
    await bar.getByRole('button', { name: 'Reset' }).click()
    await expect(page).toHaveURL(/\/genesis\/1\/1$/)
    await expect(bar.getByRole('button', { name: 'Reset' })).toHaveCount(0)
    await expect(bar.getByRole('radio', { name: 'Fused' })).toBeChecked()
  })

  test('the controls of the list are one row on a desktop', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await page.setViewportSize({ width: 1280, height: 800 })
    await loads(page, '/genesis/1/1?mode=lexical') // with Reset in the row
    const tops = await page.locator('.results-bar > *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom]))
    expect(tops.length).toBeGreaterThanOrEqual(5) // the modes, the top k, Filter, the marks, Reset
    expect(Math.max(...tops.map((t) => t[0]))).toBeLessThan(Math.min(...tops.map((t) => t[1])))
  })
})

// M173: the reader's layers
test.describe('the reader’s layers (M173)', () => {
  const EIGHT = 'speakers,leitworte,turns,cola,refrains,phrases,rare,places'
  const ALL = 'speakers,cola,leitworte,refrains,phrases,rare,wordplay,ketiv,mood,sources,turns,gematria,places,divine,reception,witnesses,mainline,prophetic'

  for (const locale of ['en', 'he'] as const) {
    test(`the layers are grouped, a set switches them, and the key folds into the address (${locale})`, async ({ page }, info) => {
      // a phone starts with the layers under one button and the key folded: the address then
      // says `key=1` for an open key, where a wider screen says `key=0` for a folded one (M182)
      const phone = info.project.name === 'phone'
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), locale)
      await loads(page, '/read/genesis/1')
      await openLayers(page)
      const layers = page.locator('.layer-panel')
      await expect(layers.locator('.layer-family')).toHaveCount(6)
      await expect(layers.locator('.layer-toggle')).toHaveCount(18)
      await expect(layers.locator('.layer-preset.on')).toHaveText(locale === 'en' ? 'Default' : 'ברירת המחדל')
      await layers.getByRole('button', { name: locale === 'en' ? 'Poetry' : 'שירה', exact: true }).click()
      await expect(page).toHaveURL(/layers=cola%2Cleitworte%2Crefrains%2Cwordplay%2Cmood/)
      await expect(layers.locator('.layer-toggle.on')).toHaveCount(5)
      const key = page.locator('details.reader-key')
      await expect(key.locator('.reader-legend > li')).toHaveCount(5)
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
        const results = await new AxeBuilder({ page }).include('.layer-panel').include('.reader-key').withTags(['wcag2a', 'wcag2aa']).analyze()
        expect(results.violations.map((v) => v.id), theme).toEqual([])
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      await key.locator('summary').click()
      await expect(page).toHaveURL(phone ? /key=1/ : /key=0/)
      if (phone) await expect(key.locator('.reader-legend')).toBeVisible()
      else await expect(key.locator('.reader-legend')).toBeHidden()
      await page.reload()
      if (phone) await expect(page.locator('details.reader-key')).toHaveAttribute('open', '')
      else await expect(page.locator('details.reader-key')).not.toHaveAttribute('open', '')
      await openLayers(page)
      await page.locator('.layer-panel').getByRole('button', { name: locale === 'en' ? 'Reset' : 'איפוס' }).click()
      await expect(page).toHaveURL(/\/read\/genesis\/1$/)
      if (phone) await expect(page.locator('details.reader-key')).not.toHaveAttribute('open', '')
      else await expect(page.locator('details.reader-key')).toHaveAttribute('open', '')
    })
  }

  test('with eight layers on the first verse is on the first screen; folded, the text starts under the layers whatever is on', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await page.setViewportSize({ width: 1366, height: 860 })
    await loads(page, `/read/genesis/1?layers=${EIGHT}`)
    const first = page.locator('.reader-text li').first()
    await expect(page.locator('.reader-legend > li')).toHaveCount(8)
    await expect(first).toBeInViewport({ ratio: 1 })
    // every layer, the key folded: the text is right under the layers
    await loads(page, `/read/genesis/1?layers=${ALL}&key=0`)
    await expect(page.locator('.layer-toggle.on')).toHaveCount(18)
    await expect(first).toBeInViewport({ ratio: 1 })
    const at = await page.evaluate(() => ({
      key: document.querySelector('details.reader-key')!.getBoundingClientRect().bottom,
      text: document.querySelector('.reader-text')!.getBoundingClientRect().top,
    }))
    expect(at.text - at.key).toBeLessThan(80)
  })

  test('a clicked word lists what the layers say about it', async ({ page }) => {
    await loads(page, '/read/genesis/1')
    const word = page.locator('.reader-text .spk').first()
    const said = (await word.getAttribute('title'))!.split('\n')
    await word.click()
    const notes = page.locator('.word-panel .word-notes li')
    await expect(notes).toHaveCount(said.length)
    await expect(notes.first()).toContainText(said[0])
    await expect(notes.first().locator('b')).toHaveText('Speakers')
    const results = await new AxeBuilder({ page }).include('.word-panel').withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
  })
})

// M174: one way to filter
test.describe('one way to filter (M174)', () => {
  // every page with a significance filter: its address, and the name of its first option
  const SIGNIFICANCE: [string, string][] = [
    ['/acrostics', 'q ≤ 0.05'],
    ['/sequences', 'q ≤ 0.05'],
    ['/shifts', 'q ≤ 0.05'],
    ['/typescenes', 'q ≤ 0.05'],
    ['/changes?view=rewrites', 'q ≤ 0.05'],
    ['/wordplay?view=rhyme', 'q ≤ 0.05'],
    ['/poetry?view=pairs', 'q ≤ 0.05'],
    ['/refrains', 'Strongest of each group'],
  ]
  for (const [path, first] of SIGNIFICANCE) {
    test(`the significance filter of ${path} is the one every list has`, async ({ page }) => {
      await loads(page, path)
      const filter = page.getByRole('radiogroup', { name: 'Significance' })
      await expect(filter.getByRole('radio').first()).toHaveText(first)
      await expect(filter.getByRole('radio').first()).toBeChecked()
      await expect(filter.getByRole('radio').last()).toHaveText('All')
      await filter.getByRole('radio', { name: 'All' }).click()
      await expect(page).toHaveURL(/[?&]q=all(&|$)/)
      await expect(filter.getByRole('radio', { name: 'All' })).toBeChecked()
      await filter.getByRole('radio').first().click()
      await expect(page).not.toHaveURL(/[?&]q=/)
    })
  }

  test('an address written before the filters were one still shows what it showed', async ({ page }) => {
    for (const path of ['/wordplay?view=rhyme&rq=all', '/changes?view=rewrites&rq=all', '/poetry?view=pairs&pq=all', '/refrains?all=1', '/shifts?q=all', '/sequences?q=0.2']) {
      await loads(page, path)
      const checked = page.getByRole('radiogroup', { name: 'Significance' }).getByRole('radio', { checked: true })
      await expect(checked, path).toHaveText(path.includes('0.2') ? 'q ≤ 0.2' : 'All')
    }
    // setting the filter takes the older spelling out
    await loads(page, '/refrains?all=1')
    await page.getByRole('radio', { name: 'Strongest of each group' }).click()
    await expect(page).toHaveURL(/\/refrains$/)
  })

  test('a choice of a few short options is a row of buttons, of more a dropdown', async ({ page }) => {
    await loads(page, '/ketiv')
    await expect(page.getByRole('combobox', { name: 'Kind' })).toBeVisible() // nine kinds and "any"
    await expect(page.getByRole('combobox', { name: 'Grammar' })).toBeVisible() // four options, but each a phrase
    await expect(page.getByRole('radiogroup', { name: 'Parallel' }).getByRole('radio')).toHaveCount(4)
    await page.getByRole('combobox', { name: 'Grammar' }).selectOption({ index: 1 })
    await expect(page).toHaveURL(/grammar=/)
    await loads(page, '/sequences')
    await expect(page.getByRole('radiogroup', { name: 'Order' }).getByRole('radio')).toHaveText(['Same order', 'Mirrored', 'Reordered', 'Any order'])
    await page.getByRole('radiogroup', { name: 'Order' }).getByRole('radio', { name: 'Mirrored' }).click()
    await expect(page).toHaveURL(/order=reverse/)
    await loads(page, '/retold')
    await expect(page.getByRole('combobox', { name: 'Show' })).toBeVisible() // six groups and "all"
    await loads(page, '/roots')
    await expect(page.getByRole('radiogroup', { name: 'Kind' })).toBeVisible()
    await loads(page, '/gematria?q=%D7%A8%D7%90%D7%A9%D7%99%D7%AA')
    await expect(page.locator('.gm-systems').getByRole('radio')).toHaveCount(4)
    await expect(page.locator('.gm-systems').getByRole('radio', { checked: true })).toContainText('Standard')
  })

  // every list page: the page as listed, and every row from the server
  const LISTS = [
    '/brackets', '/ciphers', '/citations', '/network?view=directions', '/divisions', '/gematria-links', '/gematria?q=%D7%A8%D7%90%D7%A9%D7%99%D7%AA',
    '/ketiv', '/laws', '/laws?view=laws', '/mainline', '/place-links', '/places?p=1', '/prophetic', '/retold', '/shifts?q=all',
    '/structure?view=small', '/structure?view=small&list=verses', '/sums',
    '/phrases?view=spread&all=1', '/cocited', '/spelling', '/teamim', '/reception', '/reception?unit=v%3A0', '/witnesses', '/lemma/7225', '/domains/002',
  ]
  for (const path of LISTS) {
    test(`the list of ${path} can be exported, its page and all of it`, async ({ page, request }) => {
      await loads(page, path)
      const main = page.locator('main')
      await expect(main.getByRole('button', { name: 'Export page (CSV)' }).first()).toBeVisible()
      const all = main.getByRole('link', { name: 'Export all (CSV)' }).first()
      const href = await all.getAttribute('href')
      expect(href).toMatch(/^\/api\/export\/[a-z-]+\.csv/)
      expect(href).not.toMatch(/[?&](limit|offset)=/)
      const r = await request.get(href!)
      expect(r.status(), href!).toBe(200)
      const lines = (await r.text()).trim().split(/\r?\n/)
      expect(lines.length, href!).toBeGreaterThan(1) // a header and at least a row
    })
  }

  test('a page export writes the rows on screen, a verse as its reference', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    await loads(page, '/reception')
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('main').getByRole('button', { name: 'Export page (CSV)' }).first().click()])
    expect(download.suggestedFilename()).toBe('reception-verses-p1.csv')
    const text = (await (await download.createReadStream()).toArray()).map(String).join('')
    const [header, first] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
    expect(header.split(',')).toContain('verse')
    expect(header).not.toContain('text_display')
    expect(first.length).toBeGreaterThan(0)
  })

  test('a list that placed its own pager is the shared one: an empty page past the end offers the last', async ({ page }) => {
    await page.goto('/lemma/7225?page=9')
    await page.getByRole('button', { name: /last page/i }).click()
    await expect(page).toHaveURL(/\/lemma\/7225$/)
    await expect(page.locator('.hits .hit').first()).toBeVisible()
  })
})

// M175: tables and terms
test.describe('tables and terms (M175)', () => {
  test('a p or q heading opens its glossary entry', async ({ page }) => {
    await loads(page, '/divine')
    const p = page.locator('main thead th').getByRole('button', { name: 'p', exact: true }).first()
    // by the keyboard: under a mouse the entry is open on hover, and a click closes it
    await p.focus()
    const entry = page.locator(`[id="${await p.getAttribute('aria-describedby')}"]`)
    await expect(entry).toBeVisible()
    await expect(entry).toContainText('p-value')
    await page.keyboard.press('Escape')
    await expect(entry).toBeHidden()
    // q beside it; every other page's statistics are checked with its route (`tableFaults`)
    await expect(page.locator('main thead th').getByRole('button', { name: 'q', exact: true }).first()).toBeVisible()
  })

  test('a table’s headings stay under the top bar while its rows scroll, on a desktop', async ({ page }, info) => {
    // a short window, so that the fixture's few rows scroll
    await page.setViewportSize({ width: info.project.name === 'desktop' ? 1280 : 390, height: 300 })
    await loads(page, '/masorah')
    const th = page.locator('main table.data-table thead th').first()
    await expect(th).toBeVisible()
    if (info.project.name !== 'desktop') {
      // a phone's table scrolls sideways in its wrapper: plain headings
      await expect(th).toHaveCSS('position', 'static')
      return
    }
    await expect(page.locator('main .table-wrap.fits').first()).toBeVisible()
    await expect(th).toHaveCSS('position', 'sticky')
    const offsets = await stickyOffsets(page)
    expect(offsets.length).toBeGreaterThan(0)
    for (const off of offsets) expect(Math.abs(off)).toBeLessThanOrEqual(1)
  })
})

// M176: a type and spacing scale; headings before data
test.describe('the scales, the chart palettes, headings before data (M176)', () => {
  test('a page’s heading is there while its data is still on the way', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop')
    test.setTimeout(240_000)
    // the heading of these pages is their data (a passage, a lemma, a chain): its place is held
    const HELD = /^\/(genesis|exodus|read|neighbourhood|lemma|root|domains\/|sequences\/|synopses\/)/
    // every answer but those a page has from the start (the books, the build, the addresses) waits for `open`
    let open: Promise<void> = Promise.resolve()
    await page.route('**/api/**', async (route) => {
      if (!/^\/api\/(books|meta|canon)$/.test(new URL(route.request().url()).pathname)) await open
      await route.continue().catch(() => {})
    })
    const seen = new Set<string>()
    for (const path of PAGES) {
      const name = path.split('?')[0]
      if (seen.has(name)) continue
      seen.add(name)
      let release = () => {}
      open = new Promise((r) => (release = r))
      await page.goto(path, { waitUntil: 'commit' })
      await expect(page.locator('main h1, main .heading-placeholder').first(), path).toBeAttached()
      if (!HELD.test(path)) await expect(page.locator('main h1').first(), path).not.toBeEmpty()
      // never the bare word in the page's place
      await expect(page.locator('main > p.status[role="status"]'), path).toHaveCount(0)
      release()
    }
    expect(seen.size).toBeGreaterThan(60)
  })

  test('a held page shows quiet rows, and then its data', async ({ page }) => {
    let release = () => {}
    const open = new Promise<void>((r) => (release = r))
    await page.route('**/api/ketiv**', async (route) => {
      await open
      await route.continue().catch(() => {})
    })
    await page.goto('/ketiv')
    await expect(page.locator('main h1')).not.toBeEmpty()
    const rows = page.locator('main .list-placeholder')
    await expect(rows).toBeVisible()
    await expect(rows).toHaveCSS('opacity', '1')
    await expect(rows.locator('.sr-only')).toHaveText('Loading…')
    release()
    await expect(rows).toHaveCount(0)
    await expect(page.locator('main table.data-table').first()).toBeVisible()
  })

  test('the chart colours are tokens with a dark value', async ({ page }) => {
    const token = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name)
    const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
    const sections = async () => (await Promise.all(['--sec-0', '--sec-1', '--sec-2'].map(token))).map(rgb)
    const fills = () => page.locator('.network-graph circle.node').evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).fill))])
    await loads(page, '/network')
    const swatch = page.locator('.section-legend .swatch').first()
    expect(await token('--sec-0')).toBe('#2a78d6')
    await expect(swatch).toHaveCSS('background-color', rgb('#2a78d6'))
    expect((await fills()).length).toBeGreaterThan(0)
    for (const fill of await fills()) expect(await sections()).toContain(fill)
    // the dark theme has its own values
    await page.evaluate(() => localStorage.setItem('bsim.theme', 'dark'))
    await loads(page, '/network')
    expect(await token('--sec-0')).toBe('#3987e5')
    await expect(swatch).toHaveCSS('background-color', rgb('#3987e5'))
    for (const fill of await fills()) expect(await sections()).toContain(fill)
  })

  test('the page’s text sizes are steps of the scale', async ({ page }) => {
    await loads(page, '/divine')
    const sizes = await page.evaluate(() => {
      const steps = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl'].map((s) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--fs-${s}`)) * 16)
      const size = (sel: string) => parseFloat(getComputedStyle(document.querySelector(sel)!).fontSize)
      return { steps, body: size('body'), h1: size('main h1'), h2: size('main h2'), cell: size('main table.data-table td') }
    })
    expect(sizes.steps.map((s) => Math.round(s * 10) / 10)).toEqual([12, 13.6, 15, 16, 18.4, 21.6, 25.6])
    expect(sizes.body).toBeCloseTo(15, 1)
    expect(sizes.h1).toBeCloseTo(25.6, 1)
    expect(sizes.h2).toBeCloseTo(18.4, 1)
    expect(sizes.steps.some((s) => Math.abs(s - sizes.cell) < 0.05)).toBe(true)
  })
})

// M177: saving and feedback. What writes to the server's files is in the tests of the labels and of
// the notebook above (one writer at a time); here the server's answer is replaced, so nothing is written.
test.describe('saving and feedback (M177)', () => {
  test('a label that could not be saved says so, in the page’s live region', async ({ page }) => {
    await page.route('**/api/labels**', (route) =>
      route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'disk full' }) }),
    )
    await loads(page, '/genesis/1/1')
    const region = page.getByRole('region', { name: 'Saved and removed' })
    await expect(region.getByRole('status')).toBeEmpty()
    const unsure = page.locator('.hit').first().getByRole('button', { name: 'Unsure' })
    await unsure.click()
    const alert = region.getByRole('alert')
    await expect(alert).toContainText('Could not save: 500: disk full')
    await expect(unsure).toHaveAttribute('aria-pressed', 'false')
    // it stays until it is closed, and does not cover the page for a pointer
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await page.waitForTimeout(600)
    await expect(alert).toBeVisible()
    await alert.getByRole('button', { name: 'Close' }).click()
    await expect(alert).toHaveCount(0)
  })

  test('in Hebrew the failure reads right to left, in the dark theme too', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bsim.locale', 'he')
      localStorage.setItem('bsim.theme', 'dark')
    })
    await page.route('**/api/labels**', (route) => (route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'disk full' }) })))
    await loads(page, '/genesis/1/1')
    await page.locator('.hit').first().getByRole('button', { name: 'לא בטוח' }).click()
    const alert = page.getByRole('region', { name: 'שמירות והסרות' }).getByRole('alert')
    await expect(alert).toContainText('השמירה נכשלה')
    await expect(alert).toContainText('500: disk full')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    await page.keyboard.press('Tab') // the note can be reached and closed from the keyboard
    await alert.getByRole('button', { name: 'סגירה' }).focus()
    await page.keyboard.press('Escape')
    await expect(alert).toHaveCount(0)
  })
})

test.describe('readable addresses (D174)', () => {
  test('an older address goes on to the readable one, from the server and inside the viewer', async ({ page, request }) => {
    const res = await request.get('/unit/v%3A1?mode=semantic', { maxRedirects: 0 })
    expect([res.status(), res.headers().location]).toEqual([301, '/genesis/1/2?mode=semantic'])
    await page.goto('/unit/v%3A1?mode=semantic')
    await expect(page).toHaveURL(/\/en\/genesis\/1\/2\?mode=semantic$/)
    await expect(page.locator('main h1')).toContainText('v:1')
    // opened by the viewer itself (an old bookmark in the offline app): the same page, in place
    await page.evaluate(() => {
      history.pushState(null, '', '/en/read/c%3A0%3A2?layers=rare#v4')
      dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page).toHaveURL(/\/en\/read\/genesis\/2\?layers=rare#v4$/)
    await expect(page.locator('main h1')).toContainText('c:0:2')
  })

  test('a book by another name, or in Hebrew, leads to the passage', async ({ page }) => {
    for (const [path, at] of [['/gen/1/2', '/en/genesis/1/2'], ['/en/בראשית/ב', '/en/genesis/2'], ['/read/בראשית/א', '/en/read/genesis/1'], ['/exodus', '/en/browse/1']]) {
      await page.goto(path)
      await expect.poll(() => new URL(page.url()).pathname, { message: path }).toBe(at)
      await expect(page.locator('main h1')).toBeVisible()
    }
    // the same where the server is not asked: the viewer's own way
    await page.evaluate(() => {
      history.pushState(null, '', '/en/gen/1/2')
      dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page).toHaveURL(/\/en\/genesis\/1\/2$/)
  })

  test('a passage that is not there says so, with the length of its book and a way on', async ({ page }) => {
    for (const path of ['/genesis/99', '/genesis/1/77', '/nowhere/1']) {
      const res = await page.goto(path)
      expect(res!.status(), path).toBe(404)
      await expect(page.getByRole('heading', { name: 'Page not found' }), path).toBeVisible()
      await expect(page.locator('main').getByRole('combobox'), path).toBeVisible()
    }
    await page.goto('/genesis/99')
    await page.locator('main').getByRole('link').first().click()
    await expect(page).toHaveURL(/\/en\/genesis\/\d+$/)
    await expect(page.locator('main h1')).toContainText('c:0:')
  })

  // what a search engine or WhatsApp reads (D175): the page as the server sends it
  test('the page names its passage, and what was written for a reader without scripts is not seen', async ({ page, request }) => {
    const html = await (await request.get('/en/genesis/1/2')).text()
    const picture = /property="og:image" content="([^"]+)"/.exec(html)![1]
    const png = await request.get(new URL(picture).pathname)
    expect([png.status(), png.headers()['content-type']]).toEqual([200, 'image/png'])
    expect(html).toContain('class="served"')
    // from the first paint on, before the viewer has drawn anything
    await page.route('**/assets/*.js', (r) => r.abort())
    await page.goto('/en/genesis/1/2')
    await expect(page.locator('.served')).toBeAttached()
    await expect(page.locator('.served')).toBeHidden()
    await page.unroute('**/assets/*.js')
    await page.goto('/en/genesis/1/2')
    await expect(page.locator('main h1')).toContainText('v:1')
    await expect(page.locator('.served')).toHaveCount(0)
  })

  test.describe('without scripts', () => {
    test.use({ javaScriptEnabled: false })
    test('a passage can be read, and leads on to others', async ({ page }) => {
      await page.goto('/genesis/1/2')
      await expect(page.locator('h1')).toBeVisible()
      await page.locator('.served a[href^="/genesis/"]').last().click()
      await expect(page).toHaveURL(/\/genesis\//)
      await expect(page.locator('.served p').first()).toBeVisible()
    })
  })

  test.describe('the language', () => {
    test.use({ storageState: { cookies: [], origins: [] } })
    test('a link opens in the language it was sent in, and the switch moves between the two', async ({ page }) => {
      await page.goto('/en/genesis/1/2')
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
      await expect(page.locator('main h1')).toContainText('v:1')
      await page.goto('/genesis/1/2')
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
      await expect(page.locator('main h1')).toContainText('v:1')
      await page.getByRole('button', { name: 'English', exact: true }).click()
      await expect(page).toHaveURL(/\/en\/genesis\/1\/2$/)
      await expect(page.locator('.brand')).toHaveAttribute('href', /^\/en\/?$/)
      // a choice made is kept: a Hebrew address then opens in English
      await page.goto('/genesis/2')
      await expect(page).toHaveURL(/\/en\/genesis\/2$/)
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    })
  })
})
