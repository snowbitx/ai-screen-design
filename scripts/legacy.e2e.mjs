// Run with a default build on port 4518. No model calls.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch()
const base = 'http://127.0.0.1:4518'
const file = '../ai-screen-server/docs/python-langchain/examples/publish-weekly.json'
const original = JSON.parse(await readFile(file, 'utf8'))
const errors = []
async function open() {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()))
  return p
}
try {
  const p = await open()
  await p.goto(base)
  await p.waitForURL('**/editor')
  await p.locator('.ai-panel textarea').waitFor()
  assert.equal(await p.getByText('团队交付').count(), 0)
  await p.locator('.toolbar-right input[type=file]').setInputFiles(file)
  await p.getByText('导入成功').waitFor()
  const exportPage = async () => {
    const download = p.waitForEvent('download')
    await p.getByTitle('导出').click()
    return JSON.parse(await readFile(await (await download).path(), 'utf8'))
  }
  assert.deepEqual(await exportPage(), original)
  await p
    .locator('.toolbar-right input[type=file]')
    .setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await p.getByText('页面格式错误或未确认，原稿已保留').waitFor()
  assert.deepEqual(await exportPage(), original)
  await p.getByTitle('预览').click()
  await p.locator('.canvas-node canvas').nth(1).waitFor()
  await p.goBack()
  await p.getByTitle('本机发布', { exact: false }).click()
  await p.waitForURL('**/screen?id=*')
  const url = new URL(p.url())
  const id = url.searchParams.get('id')
  await p.goto(base + '/Screen?id=' + id)
  await p.locator('.canvas-node canvas').nth(1).waitFor()
  assert.equal(await p.locator('.canvas-node').count(), 17)
  await p.goto(base + '/editor?id=' + id)
  await p.locator('.canvas-node canvas').nth(1).waitFor()
  assert.deepEqual(await exportPage(), { ...original, id })
  assert.deepEqual(errors, [])
  console.log(
    'PASS default editor, roundtrip, invalid import, preview, local publish, uppercase alias and re-edit',
  )
} finally {
  await browser.close()
}
