<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { api, team, detach } from './api'
import { useEditorStore } from '@/stores/editor'
import { readPage } from '@/utils/page'

const editor = useEditorStore()
const props = defineProps<{ cutoff: string }>()
const sources = computed(() => editor.dataSources.filter((s) => s.type === 'static'))
const busy = ref(false)
const mapping = reactive({
  sourceId: sources.value[0]?.id ?? '',
  day: 'day',
  positive: 'succeeded',
  negative: 'failed',
  threshold: 95,
  kind: 'publish',
  slots: {},
  ...team.bindings,
})
const rows = ref('')
const template = shallowRef()
watch(
  () => [mapping.sourceId, editor.dataSources],
  () => {
    rows.value = JSON.stringify(
      sources.value.find((s) => s.id === mapping.sourceId)?.data ?? [],
      null,
      2,
    )
  },
  { immediate: true },
)

async function download() {
  try {
    const data = await api('/layout', editor.page)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    link.download = 'weekly-layout.json'
    link.click()
    URL.revokeObjectURL(link.href)
  } catch (e) {
    ElMessage.error(e.message)
  }
}
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  try {
    if (!input.files?.[0]) return
    const layout = JSON.parse(await input.files[0].text())
    if (!layout?.slots || !Array.isArray(layout.nodes)) throw new Error('请选择周报布局文件')
    template.value = layout
    mapping.kind = 'task'
    ElMessage.success('已读取布局，请选择本团队的静态数据与字段')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    input.value = ''
  }
}
async function recalc() {
  if (busy.value) return
  busy.value = true
  try {
    const revision = editor.revision
    const page = JSON.parse(JSON.stringify(editor.page))
    const source = page.dataSources.find((s) => s.id === mapping.sourceId)
    if (!source) throw new Error('请先选择静态数据源')
    source.data = JSON.parse(rows.value)
    const { sourceId, kind, day, positive, negative, threshold, slots } = mapping
    const result = await api('/weekly', {
      page: template.value
        ? { canvas: template.value.canvas, nodes: template.value.nodes, dataSources: [source] }
        : page,
      sourceId,
      kind,
      day,
      positive,
      negative,
      threshold,
      slots: template.value?.slots ?? slots,
      cutoff: props.cutoff,
    })
    const summary = result.page.nodes.find(
      (n) => n.id === (result.bindings.slots.summary ?? 'summary'),
    )
    if (
      !window.confirm(
        '本次会更新两张图、汇总值和周报说明。请检查自定义文字。\n' +
          summary?.props.content +
          (template.value ? '\n导入新布局会替换当前页面并创建独立草稿。' : ''),
      )
    )
      return
    if (editor.revision !== revision) throw new Error('画布已变化，请重新核对')
    if (template.value) {
      const next = readPage(JSON.stringify(result.page))
      detach()
      editor.setPage(next)
      template.value = null
    } else if (!editor.applyDraft(result.page, revision)) throw new Error('页面已修改')
    team.bindings = result.bindings
    mapping.slots = result.bindings.slots
    ElMessage.success('已重算，请核对后保存')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <details>
    <summary>周报指标与布局</summary>
    <div class="weekly">
      <p>用于七日周报模板。按日期顺序提供两列非负计数，零分母以横线显示。</p>
      <el-select v-model="mapping.sourceId" placeholder="静态源">
        <el-option v-for="item in sources" :key="item.id" :label="item.name" :value="item.id" />
      </el-select>
      <el-radio-group v-model="mapping.kind"
        ><el-radio value="publish">发布成功率</el-radio
        ><el-radio value="task">任务完成率</el-radio></el-radio-group
      >
      <label>日期 <el-input v-model="mapping.day" placeholder="日期字段 MM/DD" /></label>
      <label>成功或完成 <el-input v-model="mapping.positive" placeholder="分子字段" /></label>
      <label>失败或未完成 <el-input v-model="mapping.negative" placeholder="其余计数字段" /></label>
      <label>关注线 (%) <el-input-number v-model="mapping.threshold" :min="0" :max="100" /></label>
      <el-input type="textarea" v-model="rows" :rows="6" placeholder="七日聚合数据" />
      <el-button type="primary" :loading="busy" @click="recalc">核对并应用周报</el-button>
      <el-button @click="download">导出无数据布局</el-button>
      <label>导入布局 <input type="file" accept=".json" @change="upload" /></label>
      <el-button v-if="template" @click="template = null">取消导入</el-button>
    </div>
  </details>
</template>
<style scoped>
summary {
  cursor: pointer;
}
.weekly {
  display: grid;
  gap: 10px;
  padding: 12px;
  background: var(--el-fill-color-light);
}
label {
  display: grid;
  align-items: center;
  grid-template-columns: 120px 1fr;
}
.el-button + .el-button {
  margin: 0;
}
</style>
