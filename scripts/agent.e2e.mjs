// Start langgraph.test.json on 2025 and the opt-in Vite build on 4517.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch()
const base = 'http://127.0.0.1:4517'
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.setDefaultTimeout(8000)
const errors = []
let calls = 0,
  cancels = 0
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
page.on('request', (r) => {
  if (r.url().includes('/cancel') && r.method() === 'POST') cancels++
})
page.on('response', (r) => {
  if (r.status() >= 400) console.error('HTTP', r.status(), new URL(r.url()).pathname)
})
page.on('dialog', (d) => d.accept())
await page.route('**/*', (r) => {
  const url = new URL(r.request().url())
  if (url.hostname !== '127.0.0.1') return r.abort()
  if (url.pathname === '/fixture/rows') {
    calls++
    return r.fulfill({ json: { result: { rows: [{ label: '一月', value: 100 }] } } })
  }
  return r.continue()
})
const panel = page.locator('.ai-panel')
const send = panel.getByRole('button', { name: '发送' })
const stop = panel.getByRole('button', { name: '停止' })
const load = async (index) => {
  const file = '../ai-screen-server/apps/agent-python/tests/fixtures/F' + index + '.json'
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByText('导入成功', { exact: true }).last().waitFor()
}
async function exportPage() {
  const wait = page.waitForEvent('download')
  await page.getByTitle('导出', { exact: true }).click()
  return JSON.parse(await readFile(await (await wait).path(), 'utf8'))
}
async function submit(input, slow = false) {
  await panel.locator('textarea').fill(input)
  await send.click()
  if (slow) return
  await send.waitFor()
  if (await page.getByText(/生成未完成/).count()) throw Error('run failed: ' + input)
}
try {
  await page.goto(base + '/editor')
  await send.waitFor()
  await load(0)
  await submit('整页')
  const whole = await exportPage()
  assert.equal(whole.nodes.length, 2)
  assert.equal(whole.dataSources.length, 1)
  assert(whole.nodes.every((n) => n.dataId === whole.dataSources[0].id))
  await page.locator('.toolbar-left span').nth(3).click()
  assert.equal((await exportPage()).nodes.length, 0)
  await page.locator('.toolbar-left span').nth(4).click()
  assert.deepEqual(await exportPage(), whole)
  await page.getByTitle('本机发布', { exact: false }).click()
  await page.waitForURL('**/screen?id=*')
  await page.reload()
  await page.locator('.canvas-node canvas').nth(1).waitFor()
  console.log('PASS whole page, shared data, undo, redo and local publish')
  await page.goto(base + '/editor')
  await load(1)
  await submit('字号')
  await panel.getByText('字号 20').first().waitFor()
  await submit('改标题')
  const titles = await exportPage()
  assert.equal(titles.nodes[1].style.fontSize, 32)
  assert.equal(titles.nodes[0].style.fontSize, 20)
  await page.getByTitle('预览', { exact: true }).click()
  await page.locator('.canvas-node').nth(1).click()
  assert.equal(await page.locator('.canvas-node').first().innerText(), 'a!')
  await page.goBack()
  assert.deepEqual(await exportPage(), titles)
  console.log('PASS chat, edit, single event and preview isolation')
  await load(2)
  const before = await exportPage()
  await submit('慢更新', true)
  await panel.locator('.draft').waitFor()
  await stop.click()
  await send.waitFor()
  assert.deepEqual(await exportPage(), before)
  assert.equal(cancels, 1)
  console.log('PASS cancel after first step, rollback once')
  await load(0)
  await submit('接口')
  await panel.getByText('请补充接口地址').first().waitFor()
  assert.equal(calls, 0)
  await submit('/fixture/rows')
  await page.locator('.canvas-node canvas').first().waitFor()
  assert(calls > 0)
  await panel.getByTitle('删除当前对话').click()
  await panel.locator('.message-box').first().waitFor({ state: 'detached' })
  assert.equal((await exportPage()).nodes.length, 1)
  console.log('PASS clarification, approved API and history deletion')
  await load(3)
  const old = await exportPage()
  await submit('改背景')
  const after = await exportPage()
  assert.deepEqual(after.nodes, old.nodes)
  assert.deepEqual(after.dataSources, old.dataSources)
  assert.equal(after.canvas.backgroundColor, '#112233')
  assert.deepEqual(errors, [])
  console.log('PASS legacy page and unchanged scripts')
} finally {
  await browser.close()
}
