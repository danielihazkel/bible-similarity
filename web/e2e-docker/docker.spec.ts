import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// A smoke check of the public image (M157, DEPLOY.md step 3) against `docker run` on :8001.
const PAGES = [
  '/',
  '/browse',
  '/findings',
  '/unit/c%3A0%3A1',
  '/read/c%3A0%3A3?layers=mainline',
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
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.locator('.error-box')).toHaveCount(0)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
      expect(errors).toEqual([])
    })
  }
}

test('a first visit is in Hebrew, and the bar offers English', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1').first()).toHaveText('התנ״ך, קורא את עצמו')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.locator('.topbar').getByRole('button', { name: 'English', exact: true }).click()
  await expect(page.locator('h1').first()).toHaveText('The Tanakh, read against itself')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})

test('the personal pages are off and say so; a stage left out (--no-nc) says not computed', async ({ page, request }) => {
  await page.addInitScript(() => localStorage.setItem('bsim.locale', 'en'))
  await page.goto('/labels')
  await expect(page.locator('.error-box')).toHaveCount(0)
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Labels' })).toHaveCount(0)
  await page.goto('/speech')
  await expect(page.locator('h1').first()).toBeVisible()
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
