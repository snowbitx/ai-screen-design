// Only run against the isolated demo server documented in the backend README.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch()
const base = 'http://127.0.0.1:4517/editor'
const name = '团队测试-' + Date.now()
const errors = []
async function open(url = base) {
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  p.setDefaultTimeout(6500)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('dialog', (d) => d.accept())
  p.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url())
  })
  await p.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
  )
  await p.goto(url)
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
async function login(p, role) {
  await p.getByRole('button', { name: /团队交付/ }).click()
  await p.getByPlaceholder('团队访问令牌').fill('demo-' + role)
  await click(p, '连接团队')
  await p.getByText('工作区页面').waitFor()
}
async function select(p) {
  await click(p, '刷新')
  await p
    .locator('.row')
    .filter({ hasText: name + ' · v' })
    .getByRole('button', { name: '打开' })
    .click()
  await p.getByText('审核并发布', { exact: true }).waitFor()
}
async function calculate(p, revision) {
  const cutoff = p.getByPlaceholder('数据截点', { exact: false })
  await cutoff.fill('12/21 09:' + (revision === 1 ? '00' : '30'))
  if (revision === 1) await p.getByText('周报指标与布局').click()
  if (revision === 2) {
    const field = p.getByPlaceholder('七日聚合数据')
    const rows = JSON.parse(await field.inputValue())
    Object.assign(rows[3], { succeeded: 167, failed: 13 })
    await field.fill(JSON.stringify(rows))
  }
  await click(p, '核对并应用周报')
  await p.getByText('已重算，请核对后保存').last().waitFor()
  await click(p, '保存草稿')
  await p.getByText('已保存修订 ' + revision).waitFor()
  await click(p, '提交审核')
  await p.getByText(new RegExp('待审核 v' + revision)).waitFor()
}
try {
  const e = await open()
  await e
    .locator('.toolbar-right input[type=file]')
    .setInputFiles('../ai-screen-server/docs/python-langchain/examples/publish-weekly.json')
  await e.getByText('导入成功').waitFor()
  await login(e, 'edit')
  await e.getByPlaceholder('大屏名称').fill(name)
  await calculate(e, 1)
  if (!(await e.getByRole('button', { name: '导出无数据布局' }).isVisible()))
    await e.getByText('周报指标与布局').click()
  const download = e.waitForEvent('download')
  await click(e, '导出无数据布局')
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert(!JSON.stringify(data).includes('release-week'))
  assert(!JSON.stringify(data).includes('91.67%'))
  assert.equal(data.nodes.length, 17)
  console.log('PASS clean 17-node template')
  const owner = await open()
  await login(owner, 'publish')
  await select(owner)
  await click(owner, '审核并发布')
  const link = owner.getByText('打开团队链接')
  await link.waitFor()
  const screen = await open(await link.getAttribute('href'))
  await screen.getByPlaceholder('团队访问令牌').fill('demo-view')
  await click(screen, '查看发布版')
  const rate = async (text) => screen.getByText(text, { exact: true }).waitFor()
  await rate('97.00%')
  assert.equal(await screen.locator('.canvas-node').count(), 17)
  console.log('PASS approved weekly snapshot in separate browser')
  await calculate(e, 2)
  await click(screen, '刷新发布版')
  await rate('97.00%')
  await select(owner)
  await click(owner, '审核并发布')
  await owner.getByText('审核并发布', { exact: true }).waitFor({ state: 'hidden' })
  await click(screen, '刷新发布版')
  await rate('97.20%')
  await screen.getByText(/46.43%/).waitFor()
  console.log('PASS draft isolation and corrected 97.20%')
  await owner.getByText('操作历史').click()
  await click(owner, '恢复该版')
  await owner
    .getByText(/^恢复 ·/)
    .first()
    .waitFor()
  await click(screen, '刷新发布版')
  await rate('97.00%')
  await click(owner, '撤回')
  await link.waitFor({ state: 'hidden' })
  await click(screen, '刷新发布版')
  await screen.getByText(/已经撤回/).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS rollback and withdrawal, expected 404')
} finally {
  await browser.close()
}
