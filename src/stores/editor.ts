import { defineStore } from 'pinia'
import type { MaterialSchema } from '@/schema/material.ts'
import type { DataSourceSchema, PageSchema } from '@/schema/page.ts'
import { useUndoRedo } from '@/composables/useUndoRedo.ts'

export const useEditorStore = defineStore('editor', () => {
  const { applyChange, startBatch, commitBatch, clear } = useUndoRedo()

  const panelVisible = reactive({
    material: true,
    layer: true,
    property: true,
    ai: true,
  })

  const page = ref<PageSchema>({
    canvas: {
      width: 1920,
      height: 1080,
      backgroundColor: '#0d121b',
    },
    // 和下面的nodes是同一个东西，用page 是聚合dsl数据。
    nodes: [],
    dataSources: [
      {
        type: 'static',
        id: '123',
        name: '销售数据',
        dataDescription: '对象数组，label 为月份名称（string），value 为销售数值（number）',
        data: [
          {
            label: '一月',
            value: 100,
          },
          {
            label: '二月',
            value: 200,
          },
          {
            label: '三月',
            value: 300,
          },
        ],
      },
      {
        type: 'static',
        id: '456',
        name: '访问数据',
        dataDescription: '对象数组，label 为月份名称（string），value 为访问量数值（number）',
        data: [
          {
            label: '一月',
            value: 1000,
          },
          {
            label: '二月',
            value: 800,
          },
          {
            label: '三月',
            value: 1100,
          },
        ],
      },
      {
        type: 'api',
        id: '567',
        name: '上升趋势',
        dataDescription: '接口响应数据结构暂未提供',
        url: '/api/data',
        interval: 2000,
        data: [],
      },
    ],
  })

  /**
   * canvas编辑器数据
   */

  // 当前编辑器组件列表
  const nodes = toRef(page.value, 'nodes')
  const canvas = toRef(page.value, 'canvas')
  const dataSources = toRef(page.value, 'dataSources')

  const revision = ref(0)
  watch(page, () => revision.value++, { deep: true, flush: 'sync' })
  function applyDraft(next: PageSchema, baseRevision: number) {
    if (revision.value !== baseRevision) return false
    startBatch()
    try {
      applyChange(canvas, 'value', next.canvas)
      applyChange(dataSources, 'value', next.dataSources)
      applyChange(nodes, 'value', next.nodes)
      selectedNodeIds.value = selectedNodeIds.value.filter((id) =>
        next.nodes.some((n) => n.id === id),
      )
    } finally {
      commitBatch()
    }
    return true
  }

  const threadScope = ref('local')
  const draftKey = ref(sessionStorage.getItem('screen-draft') || crypto.randomUUID())
  sessionStorage.setItem('screen-draft', draftKey.value)

  function setPage(newPage: PageSchema) {
    draftKey.value = newPage.id || crypto.randomUUID()
    sessionStorage.setItem('screen-draft', draftKey.value)
    if (!newPage.id) delete page.value.id
    clear()
    clearSelected()
    Object.assign(page.value, newPage)
  }

  function updateCanvas(canvasConfig: PageSchema['canvas']) {
    applyChange(canvas, 'value', canvasConfig)
  }

  // 当前选中节点的id
  const selectedNodeIds = ref([])
  // 支持多选后，拿多选的结构来维护，这样可以共用清除选中
  const selectedNodeId = computed(() => {
    return selectedNodeIds.value.length === 1 ? selectedNodeIds.value[0] : null
  })

  /**
   * 当前选中的节点
   */
  const selectedNode = computed(() => {
    return nodes.value.find((node) => node.id === selectedNodeId.value)
  })

  function setNodes(newNodes) {
    applyChange(nodes, 'value', newNodes)
  }

  function addNode(node: MaterialSchema) {
    setNodes([...nodes.value, node])
  }
  /**
   * 单选方法
   */
  function selectNode(id: string) {
    selectedNodeIds.value = [id]
  }

  function selectNodes(ids: string[]) {
    selectedNodeIds.value = ids
  }

  function findNode(id: string) {
    return nodes.value.find((node) => node.id === id)
  }

  function clearSelected() {
    selectedNodeIds.value = []
  }

  function copyNode(node: MaterialSchema) {
    const newNode = JSON.parse(JSON.stringify(node))
    newNode.id = crypto.randomUUID()
    newNode.layout.x += 20
    newNode.layout.y += 20
    addNode(newNode)
    selectNode(newNode.id)
  }

  function removeNode(node: MaterialSchema) {
    setNodes(nodes.value.filter((item) => item.id !== node.id))
    selectedNodeIds.value = selectedNodeIds.value.filter((id) => id !== node.id)
  }

  function addDataSource(dataSource: DataSourceSchema) {
    applyChange(dataSources, 'value', [...dataSources.value, dataSource])
  }

  function updateDataSource(dataSource: DataSourceSchema) {
    if (!dataSources.value.some((item) => item.id === dataSource.id)) {
      throw new Error(`数据源不存在：${dataSource.id}`)
    }
    applyChange(
      dataSources,
      'value',
      dataSources.value.map((item) => (item.id === dataSource.id ? dataSource : item)),
    )
  }

  function moveTop(node: MaterialSchema) {
    // [c,a,b,d]
    const index = nodes.value.findIndex((item) => item.id === node.id)
    const splicedNodes = nodes.value.toSpliced(index, 1)
    setNodes([node, ...splicedNodes])
  }
  function moveBottom(node: MaterialSchema) {
    // [c,a,b,d]
    const index = nodes.value.findIndex((item) => item.id === node.id)
    const splicedNodes = nodes.value.toSpliced(index, 1)
    setNodes([...splicedNodes, node])
  }

  function toggleLock(node: MaterialSchema) {
    applyChange(node, 'locked', !node.locked)
  }

  function updateNode(id: string | MaterialSchema, newNode?: MaterialSchema) {
    if (typeof id === 'object') {
      newNode = id
      id = id.id
    }

    if (!newNode) return

    const newNodes = nodes.value.map((node) => (node.id === id ? newNode : node))
    setNodes(newNodes)
  }
  return {
    panelVisible,
    revision,
    applyDraft,
    threadScope,
    draftKey,
    nodes,
    page,
    canvas,
    dataSources,
    selectedNode,
    selectNode,
    addNode,
    selectedNodeId,
    selectedNodeIds,
    selectNodes,
    clearSelected,
    findNode,
    copyNode,
    removeNode,
    addDataSource,
    updateDataSource,
    moveTop,
    moveBottom,
    toggleLock,
    updateNode,
    updateCanvas,
    setPage,
  }
})
