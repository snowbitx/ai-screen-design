import type { PageSchema } from '@/schema/page'
import { CanvasSchema, DataSourceSchema } from '@/editor/schema/common'
import { TextSchema } from '@/materials/text/schame'
import { createChartNodeSchema } from '@/materials/charts/schema'
import { z } from 'zod'

const node = z.discriminatedUnion('type', [
  TextSchema,
  createChartNodeSchema('bar-chart'),
  createChartNodeSchema('area-chart'),
  createChartNodeSchema('line-chart'),
  createChartNodeSchema('pie-chart'),
])
const source = DataSourceSchema.extend({
  dataDescription: z.string().optional(),
  data: z.json().optional(),
  interval: z.union([z.number(), z.string().regex(/^\d*$/)]).optional(),
})
const pageSchema = z.object({
  id: z.string().optional(),
  canvas: CanvasSchema,
  nodes: z.array(node),
  dataSources: z.array(source),
})

export function confirmEffects(page: PageSchema, previous?: PageSchema) {
  const review: string[] = []
  for (const n of page.nodes) {
    const previousNode = previous?.nodes.find((item) => item.id === n.id)
    for (const event of n.events ?? []) {
      if (
        !previousNode?.events?.some(
          (e) => e.code === event.code && e.type === event.type && e.name === event.name,
        )
      )
        review.push([n.name, event.type, event.code].join(' '))
    }
  }
  for (const s of page.dataSources) {
    if (
      s.type === 'api' &&
      (!previous ||
        JSON.stringify(previous.dataSources.find((v) => v.id === s.id)) !== JSON.stringify(s))
    )
      review.push([s.method ?? 'get', s.url, JSON.stringify(s.params ?? {}), s.interval].join(' '))
  }
  for (const n of page.nodes) {
    if (
      n.dataId &&
      previous &&
      !previous.nodes.some((item) => item.id === n.id && item.dataId === n.dataId)
    ) {
      const bound = page.dataSources.find((s) => s.id === n.dataId)
      if (bound?.type === 'api') review.push('将请求 ' + bound.url)
    }
  }
  return (
    !review.length ||
    window.confirm(
      '包含脚本或接口请求。仅在信任来源并检查以下内容后允许执行。\n' + review.join('\n'),
    )
  )
}

export function readPage(text: string): PageSchema {
  const page = JSON.parse(text)
  pageSchema.parse(page)
  for (const list of [page.nodes, page.dataSources]) {
    if (new Set(list.map((item) => item.id)).size !== list.length) throw Error('重复 ID')
  }
  if (!confirmEffects(page)) throw Error('未确认')
  return page
}
