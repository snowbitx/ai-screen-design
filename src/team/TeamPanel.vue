<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { api, team, detach } from './api'
import { useEditorStore } from '@/stores/editor'
import { readPage } from '@/utils/page'
import WeeklyForm from './WeeklyForm.vue'

const editor = useEditorStore()
const opened = ref(false)
const busy = ref(false)
const token = ref('')
const pages = ref<any[]>([])
const conflict = ref('')
const history = ref<any[]>([])
const review = ref<any>()
const cutoff = ref('')
const reason = ref('')
const link = computed(() => location.origin + import.meta.env.BASE_URL + 'share/' + team.id)
const saved = computed(
  () => team.id && team.saved === JSON.stringify([team.name, editor.page, team.bindings]),
)
async function run(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  try {
    await fn()
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    busy.value = false
  }
}
async function refresh() {
  if (team.actor?.role === 'viewer') return
  pages.value = await api('/pages')
  const current = pages.value.find((p) => p.id === team.id)
  history.value = []
  review.value = null
  if (!current) return
  team.pending = current.pending
  team.live = current.live
  history.value = await api('/pages/' + team.id + '/releases')
  if (team.pending) review.value = await api('/pages/' + team.id + '/reviews/' + team.pending)
}
function open() {
  opened.value = true
  if (team.actor) void run(refresh)
}
async function connect() {
  const actor = await api('/me', undefined, 'GET', token.value)
  team.actor = actor
  team.token = token.value
  token.value = ''
  editor.threadScope = JSON.stringify([actor.workspace, actor.user])
  await refresh()
}
function logout() {
  if (!window.confirm('退出团队将清空本机当前编辑内容，请确认已经保存。')) return
  detach()
  team.actor = null
  team.token = ''
  editor.threadScope = 'local'
  editor.setPage({
    nodes: [],
    dataSources: [],
    canvas: { width: 1920, height: 1080, backgroundColor: '#0d121b' },
  })
  pages.value = []
  conflict.value = ''
}
async function load(id: string) {
  if (!window.confirm('打开后将替换当前画布，请确认已保存。')) return
  const row = await api('/pages/' + id + '/draft')
  const draft = readPage(JSON.stringify(row.draft))
  editor.setPage(draft)
  Object.assign(team, {
    id,
    revision: row.revision,
    name: row.name,
    bindings: row.bindings,
    saved: JSON.stringify([row.name, draft, row.bindings]),
    pending: row.pending,
    live: row.live,
  })
  conflict.value = ''
  cutoff.value = row.bindings?.cutoff ?? ''
  await refresh()
  ElMessage.success('已打开草稿')
}
async function save(copy = false) {
  const payload = JSON.parse(
    JSON.stringify({
      baseRevision: team.revision,
      page: editor.page,
      name: team.name,
      bindings: team.bindings,
    }),
  )
  try {
    if (team.id && team.id !== editor.page.id && !copy) throw new Error('已更换画布，请另存为新页')
    const data = await (team.id && !copy
      ? api('/pages/' + team.id + '/draft', payload, 'PUT')
      : api('/pages', payload))
    if (!team.id || copy) team.live = ''
    team.id = data.id
    team.revision = data.revision
    team.pending = ''
    editor.page.id = data.id
    editor.draftKey = data.id
    payload.page.id = data.id
    team.saved = JSON.stringify([payload.name, payload.page, payload.bindings])
    conflict.value = ''
    ElMessage.success('已保存修订 ' + data.revision)
    await refresh()
  } catch (e) {
    if (e.status === 409) {
      const row = await api('/pages/' + team.id + '/draft')
      conflict.value = JSON.stringify(
        { 服务端修订: row.revision, 服务端: row.draft, 本机: editor.page },
        null,
        2,
      )
    }
    throw e
  }
}
async function submit() {
  if (!saved.value) throw new Error('请先保存当前草稿')
  await api('/pages/' + team.id + '/reviews', { revision: team.revision, cutoff: cutoff.value })
  await refresh()
}
async function reject() {
  await api('/pages/' + team.id + '/reviews/' + team.pending + '/reject', { reason: reason.value })
  reason.value = ''
  await refresh()
}
const retryKeys = new Map<string, string>()
async function release(action: string, target: string | null) {
  if (!window.confirm('确认更改正在展示的版本？')) return
  const fingerprint = JSON.stringify([team.id, action, target, team.live])
  if (!retryKeys.has(fingerprint)) retryKeys.set(fingerprint, crypto.randomUUID())
  await api('/pages/' + team.id + '/' + action, {
    expectedLive: team.live || null,
    target,
    key: retryKeys.get(fingerprint),
  })
  retryKeys.delete(fingerprint)
  await refresh()
}
const changes = computed(() => {
  if (!review.value) return ''
  const { previous, review: current } = review.value
  const changed = (key: string) =>
    current.page[key]
      .filter(
        (obj) =>
          JSON.stringify(obj) !==
          JSON.stringify(previous?.page[key].find((old) => old.id === obj.id)),
      )
      .map((obj) => obj.name)
  const removed = (previous?.page.nodes ?? []).filter(
    (n) => !current.page.nodes.some((c) => c.id === n.id),
  )
  return (
    '节点变更 ' +
    changed('nodes').join('、') +
    ' · 数据源变更 ' +
    changed('dataSources').join('、') +
    ' · 移除 ' +
    removed.length +
    ' 个节点'
  )
})
</script>
<template>
  <el-button size="small" @click="open"
    >团队交付 {{ team.id ? '· ' + team.name + ' v' + team.revision : '' }}</el-button
  >
  <el-drawer v-model="opened" title="团队交付" size="520px" append-to-body>
    <div class="team-work" v-loading="busy">
      <template v-if="!team.actor">
        <p>使用团队服务分配的访问令牌。令牌仅在本次页面会话中使用。</p>
        <el-input
          type="password"
          v-model="token"
          placeholder="团队访问令牌"
          @keyup.enter="run(connect)"
        />
        <el-button type="primary" @click="run(connect)">连接团队</el-button>
      </template>
      <template v-else>
        <div class="row">
          {{ team.actor.workspace }} / {{ team.actor.user }}
          <el-button link @click="logout">退出团队</el-button>
        </div>
        <template v-if="team.actor.role === 'editor'">
          <el-input v-model="team.name" placeholder="大屏名称" />
          <div>
            <el-button type="primary" @click="run(() => save())">保存草稿</el-button>
            <el-button v-if="team.id" @click="run(() => save(true))">另存为新页</el-button>
          </div>
          <el-input v-model="cutoff" placeholder="数据截点，例如 12 月 21 日 09:00" />
          <WeeklyForm :key="team.id" :cutoff="cutoff" />
          <template v-if="team.id && !team.pending">
            <el-button :disabled="!saved || !cutoff.trim()" @click="run(submit)"
              >提交审核</el-button
            >
          </template>
          <template v-if="conflict">
            <p>已保留本机稿。请比较两个版本，再选择另存或重新打开。</p>
            <pre>{{ conflict }}</pre>
          </template>
        </template>
        <p v-if="team.actor.role === 'viewer'">请从发布者提供的团队链接访问。</p>
        <template v-else>
          <section v-if="review">
            <strong>待审核 v{{ review.review.revision }} · {{ review.review.cutoff }}</strong>
            <p>{{ changes }}</p>
            <details>
              <summary>核对送审与线上快照</summary>
              <pre>{{ JSON.stringify(review, null, 2) }}</pre>
            </details>
            <template v-if="team.actor.role === 'publisher'">
              <el-input v-model="reason" placeholder="退回原因" />
              <el-button :disabled="!reason.trim()" @click="run(reject)">退回</el-button>
              <el-button type="primary" @click="run(() => release('releases', team.pending))"
                >审核并发布</el-button
              >
            </template>
          </section>
          <div v-if="team.live" class="row">
            <a :href="link" target="_blank" rel="noopener">打开团队链接</a>
            <el-button
              v-if="team.actor.role === 'publisher'"
              type="danger"
              plain
              @click="run(() => release('withdraw', null))"
              >撤回</el-button
            >
          </div>
          <details v-if="team.id">
            <summary>操作历史</summary>
            <div v-for="entry in history" :key="entry.id" class="row">
              <span
                >{{
                  {
                    review: '送审',
                    publish: '发布',
                    restore: '恢复',
                    withdraw: '撤回',
                    reject: '退回',
                  }[entry.kind]
                }}
                · {{ entry.actor }} · {{ new Date(entry.created).toLocaleString() }}
                {{ entry.request.reason }}</span
              >
              <el-button
                size="small"
                v-if="
                  team.actor.role === 'publisher' &&
                  ['publish', 'restore'].includes(entry.kind) &&
                  entry.id !== team.live
                "
                @click="run(() => release('restore', entry.id))"
                >恢复该版</el-button
              >
            </div>
          </details>
          <div class="row">
            <strong>工作区页面</strong><el-button link @click="run(refresh)">刷新</el-button>
          </div>
          <div v-for="item in pages" :key="item.id" class="row">
            <span>{{ item.name }} · v{{ item.revision }} {{ item.pending ? '待审' : '' }}</span>
            <el-button size="small" @click="run(() => load(item.id))">打开</el-button>
          </div>
        </template>
      </template>
    </div>
  </el-drawer>
</template>
<style scoped>
a {
  color: var(--el-color-primary);
}
summary {
  cursor: pointer;
}
section {
  display: grid;
  gap: 10px;
  padding: 14px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}
.team-work {
  display: grid;
  gap: 16px;
  font-size: 14px;
  line-height: 1.6;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
pre {
  max-height: 260px;
  overflow: auto;
  background: #101d2c;
  color: #cde3f4;
  padding: 12px;
  border-radius: 6px;
}
</style>
