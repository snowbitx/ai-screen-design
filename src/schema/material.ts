import type { ZodType } from 'zod'

interface Layout {
  x: number
  y: number
  width: number
  height: number
}

export interface MaterialEvent {
  // 事件类型
  type: string
  // 事件名
  name: string
  // 函数体
  code: string
  // 最终根据code生成的函数 保存起来用来跨物料触发
  handler?: (...args: any) => void
  // 事件标题
  title: string
}
export interface MaterialSchema {
  type: string
  name: string
  id: string
  locked?: boolean
  layout: Layout
  style?: Record<string, any>
  props: Record<string, any>
  // 数据源Id
  dataId?: string
  events?: MaterialEvent[]
}

interface SetterSchema {
  // 严格要求有 key label type
  key: String
  label: String
  type: String
  [key: string]: any
}

interface EventOption {
  label: string
  value: string
  trigger: string
  payload: string
}
export interface MaterialDefinition {
  name: string
  group: string
  icon: string
  configSchema: ZodType
  setters: SetterSchema[]
  eventOptions?: EventOption[]
  // 初始化物料时不需要id，id只在运行时需要 会拖拽drop时存入
  schema: Omit<MaterialSchema, 'id'>
}
