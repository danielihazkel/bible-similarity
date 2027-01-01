import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { PUBLIC_PORT } from '../playwright.config'

// The fixture as a public read-only server serves it (`bsim fixture-serve --public`, the switches
// of configs/public.yaml; DEPLOY.md): nothing personal, no query encoder. The viewer leaves out
// what the server does not offer instead of showing errors.
test.use({ baseURL: `http://127.0.0.1:${PUBLIC_PORT}` })

function collectErrors(page: import('@playwright/test').Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('the nav and the jump box leave out your labels and notebook', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#main-nav a[href$="/findings"]')).toHaveCount(1) // the nav is there
  await expect(page.locator('a[href$="/labels"]')).toHaveCount(0)
  await expect(page.locator('a[href$="/notebook"]')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  // the box's own field: the start page has the same field inline (M170)
  const box = page.getByRole('dialog').getByRole('combobox')
  await box.fill('findings')
  await expect(page.getByRole('option', { name: /^Findings/ })).toHaveCount(1) // pages are offered
  await box.fill('notebook')
  await expect(page.getByRole('option', { name: /^Search the text/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /^(Your )?notebook/i })).toHaveCount(0)
})

test('a unit page has no label buttons and no notebook panel', async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('/genesis/1/1')
  await expect(page.locator('.hit').first()).toBeVisible()
  await expect(page.locator('.label-buttons')).toHaveCount(0)
  await expect(page.locator('.notebook-panel')).toHaveCount(0)
  await expect(page.locator('.status.error')).toHaveCount(0)
  expect(errors).toEqual([])
})

test("a verse's neighbourhood is drawn from the stored lists alone", async ({ page }) => {
  const errors = collectErrors(page)
  await page.goto('/neighbourhood/genesis/1/1')
  await expect(page.locator('.nbh-node.centre')).toHaveCount(1)
  await expect(page.locator('.status.error')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('the labels and notebook pages say the site keeps none', async ({ page }) => {
  for (const path of ['/labels', '/notebook']) {
    await page.goto(path)
    await expect(page.getByText('This site keeps no labels or notebook')).toBeVisible()
  }
})

test('search is lexical only, and says so', async ({ page }) => {
  await page.goto('/search?q=%D7%A8%D7%90%D7%A9%D7%99%D7%AA&mode=fused')
  await expect(page.getByText('Semantic and fused search are not offered on this site')).toBeVisible()
  await expect(page.locator('.hit').first()).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Semantic' })).toHaveCount(0)
  await expect(page.locator('.status.error')).toHaveCount(0)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('the personal routes are not served', async ({ request }) => {
  for (const path of ['/api/labels', '/api/notebook', '/api/labels/queue', '/api/detector-precision']) {
    const r = await request.get(path)
    expect(r.status(), path).toBe(404)
  }
})

test('the index of every page leaves them out too, and a pin of one is not shown', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bsim.pins', '["/notebook","/map"]'))
  await page.goto('/pages')
  await expect(page.locator('.pages-row a[href$="/findings"]')).toHaveCount(1)
  await expect(page.locator('a[href$="/labels"]')).toHaveCount(0)
  await expect(page.locator('a[href$="/notebook"]')).toHaveCount(0)
  await expect(page.locator('#menu-pinned a[href$="/map"]')).toHaveCount(1)
})

test('the start page has no notebook and does not ask for one', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/notebook')) asked.push(r.url())
  })
  const errors = collectErrors(page)
  await page.goto('/browse')
  await expect(page.locator('.start-books .book-card').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('#start-notebook')).toHaveCount(0)
  expect(asked).toEqual([])
  expect(errors).toEqual([])
})
