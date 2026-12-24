import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createPinia, setActivePinia } from 'pinia'
import { ref, reactive, shallowReactive, computed, toRef, watch } from 'vue'
Object.assign(globalThis, { ref, reactive, shallowReactive, computed, toRef, watch })
Object.defineProperty(globalThis, 'sessionStorage', {
  value: { getItem: () => null, setItem() {} },
})
registerHooks({
  resolve(s, ctx, next) {
    if (s === '@/utils') s += '/' + 'index.ts'
    return next(s.startsWith('@/') ? new URL('../src/' + s.slice(2), import.meta.url).href : s, ctx)
  },
})
const { useEditorStore } = await import('../src/stores/editor.ts')
const { useUndoRedo } = await import('../src/composables/useUndoRedo.ts')
const { deepClone } = await import('../src/utils/index.ts')
test('atomic draft, undo, redo and manual change protection', () => {
  setActivePinia(createPinia())
  const e = useEditorStore()
  const h = useUndoRedo()
  const draft = deepClone(e.page)
  draft.canvas.width = 1440
  draft.nodes.push({ id: 'one', type: 'text' })
  draft.dataSources = []
  assert.equal(e.canvas.width, 1920)
  assert(e.applyDraft(draft, e.revision))
  assert.equal(e.nodes.length, 1)
  h.undo()
  assert.equal(e.nodes.length, 0)
  assert.equal(e.dataSources.length, 3)
  assert.equal(e.canvas.width, 1920)
  assert.equal(h.canUndo.value, false)
  h.redo()
  assert.equal(e.nodes.length, 1)
  const revision = e.revision
  e.canvas.width = 1500
  assert(!e.applyDraft(draft, revision))
  assert.equal(e.canvas.width, 1500)
  e.setPage(draft)
  assert.equal(h.canUndo.value, false)
})
