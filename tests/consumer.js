import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { build, preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { snowEngine } from '@nbonamy/3d-engine-snow/vite.js'
import { snowSim } from '../vite.js'
import { area, fixture, pistesOnly, withActivities } from './mountain.js'

const root = process.cwd()
mkdirSync('.check', { recursive: true })

async function smoke(resort, check) {
  const dir = mkdtempSync(resolve('.check/consumer-'))
  let server, browser
  const errors = []
  try {
    process.chdir(dir)
    fixture(resort)
    mkdirSync('node_modules/@nbonamy', { recursive: true })
    symlinkSync(root, 'node_modules/@nbonamy/3d-snow-sim', 'dir')
    const config = { configFile: false, logLevel: 'error', base: './', plugins: [snowEngine(), snowSim(resort)] }
    await build(config)
    server = await preview({ ...config, preview: { host: '127.0.0.1', port: 0 } })
    const url = server.resolvedUrls.local[0]
    const engine = process.argv.includes('--webkit') ? webkit : chromium
    browser = await engine.launch()
    const page = await browser.newPage({ viewport: { width: 1100, height: 750 } })
    page.on('pageerror', e => errors.push(e.stack))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()) })
    await page.route('**/*', route => {
      const target = route.request().url()
      if (target === url + 'api/analytics.js') return route.fulfill({ contentType: 'text/javascript', body: 'export const analytics = () => ({})' })
      if (!target.startsWith(url) || target.includes('/api/')) {
        errors.push(target)
        return route.abort()
      }
      return route.continue()
    })
    page.setDefaultTimeout(12000)
    await check(page, url)
    assert.deepEqual(errors, [])
    console.log(engine.name(), check.name, 'passed')
  } catch (error) {
    console.error(errors)
    throw error
  } finally {
    await browser?.close()
    await server?.close()
    process.chdir(root)
    rmSync(dir, { recursive: true, force: true })
  }
}

async function explore(page, url) {
  await page.goto(url + '?basic&start=lower')
  assert.equal(await page.title(), area.name)
  await page.click('#discover-passport')
  await page.waitForSelector('#passport[open]')
  assert.equal(await page.isVisible('#star-tally'), false)
  assert.equal(await page.isVisible('[data-page="secrets"]'), false)
  assert.match(await page.textContent('#badge-list'), /Both views/)
  assert.doesNotMatch(await page.innerText('#badge-list'), /hike|lunch/i)
  await page.keyboard.press('Escape')
  assert.equal(await page.textContent('#selected-start b'), 'Hill')
  assert.equal(await page.locator('#modes [data-run]:visible').count(), 1)
  await page.click('#start')
  await page.waitForSelector('body[data-state=riding] #guide')
  await page.waitForFunction(() => document.querySelector('#piste').textContent.includes('River'))
  assert.match(await page.textContent('#objective'), /E Lift/)
  assert.doesNotMatch(await page.textContent('#objective'), /hike|lunch/i)
  await page.keyboard.press('l')
  await page.waitForSelector('#resort-map[open]')
  assert.equal(await page.isVisible('#restaurant-route'), false)
  assert.equal(await page.innerText('#show-lifts small'), '0/2')
  await page.click('#map-close')
  await page.keyboard.press('f')
  await page.waitForSelector('#lookout.photograph[open]')
  await page.click('#shutter')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1'))?.photos.includes('lower'))
  await page.goto(url + 'passport/')
  await page.waitForSelector('#export:enabled')
  assert.match(await page.title(), /Two Hills/)
}

async function activities(page, url) {
  await page.goto(url + '?basic&start=upper')
  await page.click('#discover-passport')
  assert.match(await page.innerText('[data-badge=tour] p'), /hikes/i)
  await page.click('[data-badge=lunch] button')
  assert.match(await page.innerText('#remaining-list'), /Teleport and choose Cafe/)
  assert.doesNotMatch(await page.innerText('#remaining-list'), /start map/i)
  await page.click('#close-passport')
  await page.click('#start')
  await page.waitForSelector('body[data-state=riding] #board:visible')
  assert.match(await page.textContent('#objective'), /E Lift.*hike.*lunch/i)
  assert.match(await page.textContent('#board'), /Hike to Point/)
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.querySelector('#guide').textContent.includes('The bowl'))
  await page.keyboard.press('l')
  await page.click('#lift-list [data-lift="upper/chair"]')
  await page.waitForSelector('#map-feedback:visible')
  assert.equal(await page.innerText('#map-feedback b'), 'Route set for Ridge')
  assert.equal(await page.innerText('#map-feedback small'), 'Follow the gold dashes to River')
  await page.keyboard.press('l')
  assert.equal(await page.getAttribute('#lift-list [data-lift="upper/chair"]', 'aria-pressed'), 'true')
  await page.click('#map-teleport')
  await page.click('#restaurant-route')
  await page.waitForFunction(() => document.querySelector('#board').textContent.includes('Lunch at Cafe'))
  await page.keyboard.press('e')
  await page.waitForSelector('#lunch[open]')
  await page.keyboard.press('3')
  assert.equal(await page.isVisible('#dish'), false)
  await page.keyboard.press('2')
  assert.equal(await page.innerText('#dish-name'), 'Pie')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1'))?.stamps.includes('lunch'))
  await page.keyboard.press('6')
  assert.equal(await page.innerText('#dish-name'), 'Pie')
  await page.keyboard.press('e')
  await page.waitForSelector('#lunch', { state: 'hidden' })
}

async function withoutLifts(page, url) {
  await page.goto(url + '?basic&start=upper')
  await page.click('#welcome-map')
  await page.click('#key-guide summary')
  assert.doesNotMatch(await page.innerText('#key-guide'), /lift|hike|lunch/i)
  await page.click('#key-guide summary')
  await page.click('#start')
  await page.waitForSelector('body[data-state=riding] #guide')
  assert.equal(await page.innerText('#guide b'), 'Resort map')
  await page.keyboard.press('l')
  await page.waitForSelector('#resort-map[open]')
  assert.equal(await page.isVisible('#show-lifts'), false)
  assert.equal(await page.innerText('#show-pistes small'), '0/2')
  await page.click('#map-teleport')
  await page.click('#lift-list [data-piste="lower/trail"]')
  await page.waitForFunction(() => document.querySelector('#piste').textContent.includes('River'))
  await page.keyboard.press('b')
  assert.doesNotMatch(await page.innerText('#badge-list'), /lifts?|hikes?|lunch/i)
  await page.click('[data-badge=tour] button')
  assert.doesNotMatch(await page.innerText('#pages-content'), /lifts?|hikes?/i)
  await page.click('#close-passport')
  await page.keyboard.press('p')
  await page.waitForSelector('body[data-state=paused]')
  assert.doesNotMatch(await page.innerText('main'), /lifts?|lunch/i)
}

await smoke(area, explore)
await smoke(withActivities, activities)
await smoke(pistesOnly, withoutLifts)
