import { confirmEffects } from '@/utils/page'
import { Client } from '@langchain/langgraph-sdk'
import { ElMessage } from 'element-plus'
import { useEditorStore } from '@/stores/editor'
import { getAllMaterialSchema } from '@/materials'
import { CanvasSchema, DataSourceSchema, SCHEMA_VERSION } from '@/editor/schema/common'
import { toJSONSchema } from '@/utils/agent-schema'
import contextTypes from '@/runtime/context-types.ts?raw'

import { team } from '@/team/api'
function contract() {
  return {
    version: SCHEMA_VERSION,
    material: getAllMaterialSchema(),
    canvas: toJSONSchema(CanvasSchema),
    dataSource: toJSONSchema(DataSourceSchema),
    contextTypes,
  }
}

function content(value: unknown) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map((part) => part?.text ?? '').join('')
  return ''
}

type Frame = Record<string, any>
type Run = {
  key: string
  thread: string
  id?: string
  stopped: boolean
  cancellation?: Promise<void>
}

export function useScreenAgent() {
  const preview = shallowRef<import('@/schema/page').PageSchema>()
  const editor = useEditorStore()
  const apiUrl = team.actor ? import.meta.env.VITE_TEAM_AGENT_URL : import.meta.env.VITE_AGENT_URL
  const client = new Client({
    apiUrl,
    defaultHeaders: team.actor ? { Authorization: 'Bearer ' + team.token } : {},
  })
  const key = computed(() => ['screen-v2', apiUrl, editor.threadScope, editor.draftKey].join(':'))
  const messages = ref<{ id: string; type: string; text: string }[]>([])
  const values = shallowRef<Frame>({})
  const busy = ref(false)
  const loadingHistory = ref(false)
  const isLoading = computed(() => busy.value || loadingHistory.value)
  let current: Run | undefined
  let generation = 0

  function showHistory(state: Frame) {
    messages.value = (state?.messages ?? [])
      .filter((m) => ['ai', 'human'].includes(m.type))
      .map((m) => ({ id: m.id, type: m.type, text: content(m.content) }))
  }

  async function restore(scope: string) {
    const serial = ++generation
    const id = localStorage.getItem(scope)
    messages.value = []
    values.value = {}
    loadingHistory.value = !!id
    if (!id) return
    try {
      const state = await client.threads.getState(id)
      if (serial === generation) showHistory(state.values)
    } catch (e) {
      if (e?.status === 404) localStorage.removeItem(scope)
      else if (serial === generation) ElMessage.warning('历史暂时无法读取')
    } finally {
      if (serial === generation) loadingHistory.value = false
    }
  }

  function cancel(run: Run) {
    run.stopped = true
    preview.value = undefined
    if (run.id && !run.cancellation) {
      run.cancellation = client.runs
        .cancel(run.thread, run.id, true, 'rollback')
        .then(() => undefined)
        .catch(() => {
          ElMessage.warning('已丢弃本地结果，请检查服务端运行状态')
        })
    }
    return run.cancellation
  }

  function stop() {
    if (current) void cancel(current)
  }
  watch(
    key,
    (scope) => {
      stop()
      void restore(scope)
    },
    { immediate: true, flush: 'sync' },
  )
  onBeforeUnmount(() => {
    generation++
    stop()
  })

  async function submit(text: string) {
    if (!text.trim() || isLoading.value) return
    const run: Run = {
      key: key.value,
      thread: localStorage.getItem(key.value) ?? '',
      stopped: false,
    }
    current = run
    busy.value = true
    values.value = {}
    const requestId = crypto.randomUUID()
    const revision = editor.revision
    const page = JSON.parse(JSON.stringify(editor.page))
    const selectedNodeIds = [...editor.selectedNodeIds]
    const human = { type: 'human', id: requestId, content: text }
    messages.value.push({ type: 'human', id: requestId, text })
    try {
      let cached = false
      if (run.thread) {
        try {
          const state = await client.threads.getState<Frame>(run.thread)
          cached = state.values?.schema?.version === SCHEMA_VERSION
        } catch (e) {
          if (e?.status !== 404) throw e
          run.thread = ''
        }
      }
      if (!run.thread && !run.stopped) {
        run.thread = (await client.threads.create()).thread_id
        localStorage.setItem(run.key, run.thread)
      }
      if (run.stopped) return
      const input = {
        requestId,
        page,
        selectedNodeIds,
        dataSources: page.dataSources,
        messages: [human],
        ...(!cached ? { schema: contract() } : {}),
      }
      const stream = client.runs.stream(run.thread, 'screen_design_agent', {
        input,
        streamMode: ['values', 'messages-tuple'],
        config: { recursion_limit: 80 },
        onRunCreated: ({ run_id }) => {
          run.id = run_id
          if (run.stopped) void cancel(run)
        },
      })
      let last: Frame = {}
      for await (const frame of stream) {
        if (run.stopped) break
        if (frame.event === 'error') throw new Error('生成失败')
        if (frame.event === 'values') {
          const v: Frame = frame.data
          if (v.requestId !== requestId) continue
          last = v
          // Initial checkpoint can still contain progress from the previous turn.
          if (
            (!v.completedRequestId || v.completedRequestId === requestId) &&
            (v.currentTaskIndex ?? 0) >= (values.value.currentTaskIndex ?? 0)
          ) {
            values.value = v
            if (v.currentTaskIndex > 0 && v.taskResults?.length === v.currentTaskIndex)
              preview.value = v.page
          }
        }
        if (frame.event === 'messages') {
          const [msg, meta] = frame.data as any
          if (!meta?.tags?.includes('screen-public') || !content(msg.content)) continue
          const prev = messages.value.at(-1)
          if (prev?.type === 'ai') prev.text += content(msg.content)
          else messages.value.push({ id: msg.id, type: 'ai', text: content(msg.content) })
        }
      }
      if (run.stopped || !run.id) return
      const status = await client.runs.get(run.thread, run.id)
      if (status.status !== 'success') throw new Error('未确认完成')
      if (last.completedRequestId !== requestId) {
        last = (await client.threads.getState<Frame>(run.thread)).values
      }
      if (run.stopped) return
      if (last.completedRequestId !== requestId) throw new Error('缺少终态')
      if (last.editPlan?.length) {
        if (
          last.currentTaskIndex !== last.editPlan.length ||
          last.taskResults?.length !== last.currentTaskIndex
        )
          throw new Error('步骤不完整')
        if (!confirmEffects(last.page, page)) {
          ElMessage.warning('已放弃本轮修改')
          showHistory(last)
          return
        }
        if (!editor.applyDraft(last.page, revision)) ElMessage.warning('页面已修改，AI 结果未应用')
      }
      showHistory(last)
      values.value = last
    } catch {
      if (!run.stopped) ElMessage.error('生成未完成，原页面已保留。请检查服务连接或输入。')
    } finally {
      preview.value = undefined
      await run.cancellation
      if (run.stopped && key.value === run.key) await restore(run.key)
      current = undefined
      busy.value = false
    }
  }

  async function clearHistory() {
    if (isLoading.value) return
    const scope = key.value
    const id = localStorage.getItem(scope)
    busy.value = true
    try {
      if (id) await client.threads.delete(id)
      localStorage.removeItem(scope)
      if (scope === key.value) await restore(scope)
    } catch {
      ElMessage.error('会话删除失败')
    } finally {
      busy.value = false
    }
  }
  return { preview, submit, stop, clearHistory, messages, values, isLoading }
}
