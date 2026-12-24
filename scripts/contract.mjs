// Node 24 executes the same TS/Zod definitions used by Vite. Skip component rendering here.
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { z } from 'zod'

const root = new URL('../src/', import.meta.url)
registerHooks({
  resolve(s, ctx, next) {
    return next(s.startsWith('@/') ? new URL(s.slice(2), root).href : s, ctx)
  },
  load(url, ctx, next) {
    if (url.endsWith('.vue')) {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    return next(url, ctx)
  },
})
const { CanvasSchema, DataSourceSchema, SCHEMA_VERSION } = await import('@/editor/schema/common.ts')
const { toJSONSchema } = await import('@/utils/agent-schema.ts')
const definitions = []
for (const path of ['charts', 'text']) {
  const module = await import('@/materials/' + path + '/index.ts')
  module.install((item) => definitions.push(item))
}
const schema = {
  version: SCHEMA_VERSION,
  material: definitions.map(({ name, schema, configSchema, eventOptions }) => ({
    type: schema.type, name, configSchema: toJSONSchema(configSchema), eventOptions,
  })),
  canvas: toJSONSchema(CanvasSchema),
  dataSource: toJSONSchema(DataSourceSchema),
  contextTypes: readFileSync(new URL('runtime/context-types.ts', root), 'utf8'),
}

const files = process.argv.slice(2)
if (!files.length) console.log(JSON.stringify(schema, null, 2))
const page = z.object({
  id: z.string().optional(),
  canvas: CanvasSchema,
  dataSources: z.array(DataSourceSchema),
  nodes: z.array(z.discriminatedUnion('type', definitions.map((d) => d.configSchema))),
})
for (const path of files) {
  const value = JSON.parse(readFileSync(path, 'utf8'))
  assert.deepStrictEqual(page.parse(value), value)
  const ids = new Set(value.dataSources.map((source) => source.id))
  assert(value.nodes.every((node) => !node.dataId || ids.has(node.dataId)))
  console.log('PASS', path, value.nodes.length, 'nodes')
}
