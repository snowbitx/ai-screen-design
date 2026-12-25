<script setup lang="ts">
import { Icon } from '@iconify/vue'
import MonacoEditor from '@/components/MonacoEditor/index.vue'
import { useEditorStore } from '@/stores/editor.ts'
import { storeToRefs } from 'pinia'
import { ElMessage } from 'element-plus'
import DatasourceManager from '@/editor/toolbar/components/DatasourceManager.vue'
import { useRouter } from 'vue-router'
import { detach, team } from '@/team/api'
import { readPage } from '@/utils/page'
import { publishPage } from '@/utils/publish.ts'

defineOptions({
  name: 'ToolbarRight',
})

const router = useRouter()
const editorStore = useEditorStore()
const { page } = storeToRefs(editorStore)
const { panelVisible } = editorStore
const visible = ref(false)
const dataSourceVisible = ref(false)
const dataSourceManagerRef = useTemplateRef('dataSourceManagerRef')

const jsonText = ref('')

function previewJson() {
  visible.value = true
  jsonText.value = JSON.stringify(page.value, null, 2)
}

function onConfirm() {
  try {
    editorStore.setPage(readPage(jsonText.value))
    visible.value = false
  } catch {
    ElMessage.error('页面格式错误或未确认，原稿已保留')
  }
}

function onExport() {
  const json = JSON.stringify(page.value, null, 2)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'screen-design.json'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

const inputRef = useTemplateRef('inputRef')

async function onFileChange(e) {
  const file: File = e.target.files[0]
  if (!file) return
  const text = await file.text()
  try {
    const newPage = readPage(text)
    if (team.actor) detach()
    editorStore.setPage(newPage)
    ElMessage.success('导入成功')
  } catch {
    ElMessage.error('页面格式错误或未确认，原稿已保留')
  } finally {
    e.target.value = ''
  }
}
function onImport() {
  inputRef.value.click()
}

function openDataSource() {
  dataSourceVisible.value = true
}

function onSave() {
  // 调用 DataSourceManager 中暴漏的方法
  dataSourceManagerRef.value.save()
  dataSourceVisible.value = false
}

function onPreview() {
  router.push('/preview')
}

function onPublish() {
  if (
    team.actor &&
    !window.confirm('本机发布会将页面数据存入此浏览器，退出团队后仍可读取。确认继续？')
  )
    return
  const id = publishPage(page.value)
  if (editorStore.draftKey !== id) {
    const prefix =
      ['screen-v2', import.meta.env.VITE_AGENT_URL, editorStore.threadScope].join(':') + ':'
    const thread = localStorage.getItem(prefix + editorStore.draftKey)
    if (thread) {
      localStorage.setItem(prefix + id, thread)
      localStorage.removeItem(prefix + editorStore.draftKey)
    }
    editorStore.draftKey = id
    sessionStorage.setItem('screen-draft', id)
  }
  router.push(`/screen?id=${id}`)
}
</script>

<template>
  <div class="flex gap-20 toolbar-right justify-end">
    <span
      :class="{ active: panelVisible.ai }"
      @click="panelVisible.ai = !panelVisible.ai"
      title="AI 面板"
    >
      <Icon icon="mdi:robot-outline"></Icon>
    </span>
    <span title="预览" @click="onPreview">
      <Icon icon="material-symbols:preview"></Icon>
    </span>
    <span @click="previewJson">
      <Icon icon="codicon:json"> </Icon>
    </span>
    <span title="本机发布，仅当前浏览器" @click="onPublish">
      <Icon icon="fluent-mdl2:web-publish"></Icon>
    </span>
    <span @click="openDataSource">
      <Icon icon="mdi:database"></Icon>
    </span>
    <span @click="onImport">
      <icon icon="mdi:import"></icon>
    </span>
    <span title="导出" @click="onExport">
      <icon icon="mdi:export"></icon>
    </span>
    <input type="file" v-show="false" ref="inputRef" @change="onFileChange" />
    <el-drawer destroy-on-close title="编辑 JSON" size="800" v-model="visible">
      <MonacoEditor v-model="jsonText" />
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="onConfirm">确认</el-button>
      </template>
    </el-drawer>
    <el-dialog destroy-on-close title="数据源配置" v-model="dataSourceVisible" width="800">
      <!--   数据源管理   -->
      <DatasourceManager ref="dataSourceManagerRef"></DatasourceManager>
      <template #footer>
        <el-button @click="dataSourceVisible = false">取消</el-button>
        <el-button @click="onSave" type="primary">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.toolbar-right {
  span {
    border: 1px solid #3b465b;
    border-radius: 4px;
    cursor: pointer;
    &.active {
      background-color: #299467;
    }
  }
}
</style>
