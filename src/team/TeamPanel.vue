<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { api, team, detach } from './api'
import { useEditorStore } from '@/stores/editor'
import { readPage } from '@/utils/page'

const editor = useEditorStore()
const opened = ref(false)
const busy = ref(false)
const token = ref('')
const pages = ref<any[]>([])
const conflict = ref('')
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
  if (team.actor?.role !== 'viewer') pages.value = await api('/pages')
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
          <template v-if="conflict">
            <p>已保留本机稿。请比较两个版本，再选择另存或重新打开。</p>
            <pre>{{ conflict }}</pre>
          </template>
        </template>
        <p v-if="team.actor.role === 'viewer'">请从发布者提供的团队链接访问。</p>
        <template v-else>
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
