import { chromium } from 'playwright-core'
import { unzipSync, strFromU8 } from 'fflate'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
  args: ['--disable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 830 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(process.argv[2] || 'http://localhost:5173/')
  page.setDefaultTimeout(12000)
  const click = async (s) => page.locator(s).click()
  const hit = (s, p = page) => p.getByRole('button', { name: s, exact: true }).click()
  const price = (p = page) => p.locator('.totals strong').innerText()
  await page.waitForSelector('.shot')
  await hit('Play')
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.45)
  await hit('Pause')
  await hit('Split')
  assert.equal(await page.locator('.shot').count(), 8)
  await hit('Undo')
  assert.equal(await page.locator('.shot').count(), 7)
  await hit('Fit to budget')
  await hit('Apply 4 changes')
  assert.equal(await price(), '$3.366')
  await page.locator('.shot').nth(3).click()
  await page.locator('textarea').fill('Two amber lights blink just once.')
  await hit('Export pack')
  const saving = page.waitForEvent('download', { timeout: 40000 })
  await hit('Download ZIP')
  const files = unzipSync(await readFile(await (await saving).path()))
  assert.equal(Object.keys(files).length, 26)
  assert.equal(
    JSON.parse(strFromU8(files['requests/04.json'])).input.prompt,
    'Two amber lights blink just once.',
  )
  assert.equal(JSON.parse(strFromU8(files['conditioned/04.json'])).input.aspect_ratio, undefined)
  assert.equal(JSON.parse(strFromU8(files['plan.json'])).estimate_usd, 3.366)
  console.log('Playback, split, undo, fit and ZIP passed.')
  if (process.env.ROOM_TEST) {
    await hit('Share')
    await hit('Create room')
    await page.waitForSelector('#link')
    const other = await browser.newPage()
    await other.goto(page.url())
    await other.waitForSelector('.shot')
    await hit('Close')
    await hit('One more take', other)
    await page.waitForFunction(
      () => document.querySelector('.totals strong').innerText === '$4.166',
    )
    assert.equal(await price(), await price(other))
    console.log('Two-session room test passed.')
    await other.close()
    await page.getByText('Exit room').click()
    await page.waitForTimeout(800)
  }
  const network = []
  page.on('request', (r) => {
    if (r.method() === 'POST') network.push(r.url())
  })
  console.time('Local scan')
  await hit('Open cut')
  await page.locator('input[type=file]').setInputFiles('public/film/signal.mp4')
  await page.waitForFunction(
    () => document.body.innerText.includes('Video stayed on this device'),
    null,
    { timeout: 60000 },
  )
  console.log(await page.locator('.shot').evaluateAll((arr) => arr.map((a) => a.title)))
  assert.equal(await page.locator('.shot').count(), 7)
  assert.deepEqual(network, [])
  assert.deepEqual(errors, [])
  console.timeEnd('Local scan')
  console.log('Local scan passed.')
  await hit('Open cut')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Plan.cutroom',
      mimeType: 'application/json',
      buffer: Buffer.from(files['Plan.cutroom']),
    })
  await page.getByText('Plan opened', { exact: true }).waitFor()
  assert.equal(await price(), '$3.366')
  console.log('Round-trip project passed.')
} finally {
  await browser.close()
}
