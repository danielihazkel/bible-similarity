import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// A smoke check of the public image (M157, DEPLOY.md step 3) against `docker run` on :8001.
const PAGES = [
  '/',
  '/browse',
  '/findings',
  '/genesis/1',
  '/read/genesis/3?layers=mainline',
  '/sequences',
  '/phrases',
  '/laws',
  '/laws?pair=4',
  '/prophetic',
  '/mainline',
  '/language',
  '/places',
  '/genealogy',
  '/eval',
  '/about',
]

for (const lang of ['en', 'he'] as const) {
  for (const path of PAGES) {
    test(`${lang}: ${path} loads, without serious accessibility violations`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('bsim.locale', l), lang)
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(path)
      await expect(page.locator('main h1').first()).toBeVisible()
      await expect(page.locator('.error-box')).toHaveCount(0)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
      expect(errors).toEqual([])
    })
  }
}

test('a first visit is in Hebrew, and the bar offers English', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('main h1').first()).toHaveText('התנ״ך, קורא את עצמו')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.locator('.topbar').getByRole('button', { name: 'English', exact: true }).click()
  await expect(page.locator('main h1').first()).toHaveText('The Tanakh, read against itself')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})

test('the personal pages are off and say so; a stage left out (--no-nc) says not computed', async ({ page, request }) => {
  await page.addInitScript(() => localStorage.setItem('bsim.locale', 'en'))
  await page.goto('/labels')
  await expect(page.locator('.error-box')).toHaveCount(0)
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Labels' })).toHaveCount(0)
  await page.goto('/speech')
  await expect(page.locator('main h1').first()).toBeVisible()
  const { build } = await (await request.get('/api/meta')).json()
  const absent = page.getByText(/not computed in this build/i)
  if (build.stages_run.includes('voices')) await expect(absent).toHaveCount(0) // the full bundle
  else await expect(absent.first()).toBeVisible()
})

test('a clip of the front page plays (D173)', async ({ page }) => {
  await page.goto('/')
  const clip = page.locator('.clip').first()
  await clip.locator('.clip-frame').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect.poll(() => clip.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.5)
})

test('a link has a title and a picture of its own, and what is no page is not found (D174, D175)', async ({ request }) => {
  const html = await (await request.get('/psalms/14/2')).text()
  expect(html).toContain('<title>תהילים יד:ב')
  const picture = /property="og:image" content="([^"]+)"/.exec(html)![1]
  const png = await request.get(new URL(picture).pathname)
  expect([png.status(), png.headers()['content-type']]).toEqual([200, 'image/png'])
  const old = await request.get('/unit/c%3A26%3A13', { maxRedirects: 0 })
  expect(old.status()).toBe(301)
  for (const path of ['/psalms/151', '/nowhere', '/cards/nowhere/1.png', '/sitemaps/nowhere.xml']) expect((await request.get(path)).status(), path).toBe(404)
  const robots = await (await request.get('/robots.txt')).text()
  const main = /^Sitemap: (\S+)$/m.exec(robots)
  if (!main) return expect(robots).toContain('Disallow: /\n') // a server without a main address
  const sitemap = await request.get(new URL(main[1]).pathname)
  expect(await sitemap.text()).toContain('<sitemapindex')
})
