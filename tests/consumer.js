import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { build, preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { snowEngine } from '@nbonamy/3d-engine-snow/vite.js'
import { snowSim } from '../vite.js'
import { area, fixture, pistesOnly, withAccess, withActivities, withPhotos, withStadiums } from './mountain.js'

const root = process.cwd()
mkdirSync('.check', { recursive: true })
// The ride clock advances by at most 100 ms per draw. Give full descents
// extra wall time on software renderers while keeping UI waits short.
const descent = { timeout: 90000 }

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
      if (target.startsWith('blob:' + url)) return route.continue()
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
  await page.keyboard.press('v')
  await page.waitForSelector('#lookout[open] #compass:not(:empty)')
  // The compass opens immediately. The first rendered frame surveys the peaks.
  await page.locator('#peak-right').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#skyline button').count(), 0)
  assert.ok(await page.isVisible('#peak-photo'))
  await page.keyboard.press('v')
  await page.keyboard.press('f')
  await page.waitForSelector('#lookout.photograph[open]')
  assert.equal(await page.getAttribute('#selfie', 'aria-pressed'), 'true')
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
  await page.keyboard.press('v')
  await page.getByRole('button', { name: /East 2,255 m/ }).waitFor()
  await page.keyboard.press('f')
  assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true')
  assert.equal(await page.isVisible('#peak-tools'), false)
  assert.match(await page.innerText('#camera-title'), /Upper · Field · 2,\d{3} m/)
  await page.keyboard.press('Space')
  await page.waitForSelector('#download-shot[href]')
  await page.keyboard.press('b')
  await page.waitForSelector('#passport[open] #photo-grid button')
  assert.match(await page.innerText('#photo-grid button'), /Field/)
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('#lookout.photograph[open]'))
  await page.keyboard.press('f')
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

async function access(page, url) {
  // Exercise the dense sign atlas and the village strip in both renderers.
  const landmarks = Array.from({ length: 540 }, (_, i) => ({
    name: 'Point ' + i, type: 'summit', at: [100 + 12 * (i % 30), -425 + 50 * Math.floor(i / 30)],
  }))
  let loaded = false
  await page.route(url + 'test/sectors/upper/scenery.json', route => {
    loaded = true
    return route.fulfill({ json: { landmarks } })
  })
  await page.goto(url + '?basic&start=upper')
  await page.click('#discover-passport')
  await page.click('[data-badge=pistes] button')
  await page.waitForFunction(() => document.querySelector('#remaining-list').textContent.includes('40 m'))
  await page.click('#close-passport')
  await page.click('#start')
  const queue = (direction, options) => page.waitForFunction(direction => {
    const board = document.querySelector('#board')
    return !board.hidden && board.textContent.includes('Ridge ' + direction)
  }, direction, options)
  await queue('downhill')
  assert.ok(loaded)
  assert.equal(await page.getAttribute('#board svg', 'aria-label'), 'Funicular')
  await page.keyboard.press('e')
  await queue('uphill')
  assert.match(await page.textContent('#piste'), /River/)
  await page.keyboard.press('e')
  await queue('downhill')
  assert.match(await page.textContent('#piste'), /Field/)
  // Ride the short piste to the intermediate station.
  await queue('uphill', descent)
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1'))?.pistes.includes('upper/trail'))
  await page.keyboard.press('l')
  await page.waitForSelector('#resort-map[open]')
  assert.equal(await page.textContent('#show-lifts small'), '1/2')
  const row = page.locator('#lift-list [data-lift="upper/chair"]')
  assert.equal(await row.count(), 1)
  assert.match(await row.textContent(), /Funicular uphill/)
  await row.click()
  await page.waitForSelector('#resort-map', { state: 'hidden' })
  await page.keyboard.press('e')
  await queue('downhill')
  await page.keyboard.press('p')
  await page.waitForSelector('body[data-state=paused]')
  assert.equal(await page.textContent('#day-lifts'), '3')
}

async function slalom(page, url) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('test.passport.v1')) localStorage.setItem('test.passport.v1', '{"field":1}')
  })
  await page.goto(url + '?basic&start=lower')
  await page.click('#discover-passport')
  assert.match(await page.textContent('[data-badge=field]'), /Best 1 \/ 2/)
  assert.match(await page.textContent('[data-badge=river]'), /Best 0 \/ 3/)
  await page.click('[data-badge=river] button')
  assert.equal(await page.textContent('#remaining-title'), 'River')
  assert.deepEqual(await page.locator('#remaining-list li').allTextContents(),
    ['Gate 1 · Right', 'Gate 2 · Left', 'Gate 3 · Right', 'Cross the finish'])
  await page.click('#close-passport')
  await page.click('#start')
  // Coasting down the centre misses every offset gate but crosses the finish.
  await page.waitForFunction(() => document.querySelector('#run-stat').textContent === '0 / 3 gates')
  await page.waitForFunction(() => document.querySelector('#reward:not([hidden]) strong')?.textContent === '0 / 3 gates', null, descent)
  assert.equal(await page.textContent('#reward small'), 'River')

  await page.goto(url + 'passport/')
  await page.waitForSelector('#import:enabled')
  const file = { format: 'test-passport-and-photos/v1', raw: '{"field":2,"river":2}', photos: [] }
  await page.setInputFiles('#file', { name: 'scores.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.waitForSelector('#review:visible')
  const scores = await page.locator('tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent)))
  assert.deepEqual(scores.filter(([label]) => label.endsWith('Gates')),
    [['Field · Gates', '1', '2', '2'], ['River · Gates', '0', '2', '2']])
  assert.equal((await page.textContent('#badges')).trim(), 'Field')
  await page.click('#apply')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1')).river === 2)
}

async function photos(page, url) {
  const targets = () => page.evaluate(() => JSON.parse(localStorage.getItem('test.passport.v1')).photoTargets)
  async function shoot() {
    await page.click('#shutter')
    await page.waitForSelector('#photo-result:visible')
    assert.match(await page.textContent('#photo-result'), /Saved to passport|Session only/)
  }
  await page.goto(url + '?basic&start=upper')
  await page.click('#welcome-map')
  await page.click('#start')
  await page.waitForSelector('body[data-state=riding] #guide')
  await page.keyboard.press('f')
  await shoot()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1'))?.photos.includes('upper'))
  assert.deepEqual(await targets(), [])
  // The marker is baked into the scenery. The skier is still on approach.
  await page.click('#scenery')
  await shoot()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1')).photoTargets.length)
  assert.deepEqual(await targets(), ['marker'])
  await page.click('#view-photos')
  await page.click('[data-page=badges]')
  await page.click('[data-badge=album] button')
  assert.match(await page.innerText('#remaining-list'), /After the turn/)
  assert.doesNotMatch(await page.innerText('#remaining-list'), /Marker/)
  await page.click('#close-passport')
  await page.click('#close-camera')
  // The synthetic slope loses 1 m of altitude per 5 m downhill.
  await page.waitForFunction(() => parseInt(document.querySelector('#stats time').textContent.replace(',', '')) <= 2247,
    null, descent)
  await page.keyboard.press('f')
  await page.click('#scenery')
  assert.deepEqual(await targets(), ['marker'])
  // This frame would finish the collection, but the first JPEG fails.
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = callback => {
      HTMLCanvasElement.prototype.toBlob = original
      callback(null)
    }
  })
  await page.click('#shutter')
  await page.waitForFunction(() => document.querySelector('#photo-result').textContent.includes('Couldn’t save'))
  await page.click('#view-photos')
  await page.click('[data-page=badges]')
  assert.equal(await page.locator('[data-badge=album].earned').count(), 0)
  await page.click('#close-passport')
  assert.deepEqual(await targets(), ['marker'])
  await shoot()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('test.passport.v1')).photoTargets.includes('slide'))
  await page.click('#view-photos')
  await page.click('[data-page=badges]')
  await page.waitForSelector('[data-badge=album].earned')
  await page.goto(url + 'passport/')
  const file = page.waitForEvent('download')
  await page.click('#export')
  const backup = await file
  await page.evaluate(() => {
    const key = 'test.passport.v1'
    const book = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify({ ...book, photoTargets: ['marker'] }))
  })
  await page.setInputFiles('#file', await backup.path())
  await page.waitForSelector('#review:visible')
  assert.match(await page.innerText('tbody'), /Photo targets/)
  assert.match(await page.innerText('#badges'), /Two frames/)
  await page.click('#apply')
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Passport saved'))
  assert.deepEqual(await targets(), ['marker', 'slide'])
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
await smoke(withAccess, access)
await smoke(withStadiums, slalom)
await smoke(withPhotos, photos)
