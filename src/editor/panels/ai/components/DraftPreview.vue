<script setup lang="ts">
import type { PageSchema } from '@/schema/page'
import { getMaterialComponent } from '@/materials'

const props = defineProps<{ page: PageSchema }>()
// This subtree has no event handlers or external data source access.
provide(
  'dataSources',
  computed(() => props.page.dataSources.filter((s) => s.type === 'static')),
)
const scale = computed(() =>
  Math.min(310 / props.page.canvas.width, 180 / props.page.canvas.height),
)
</script>
<template>
  <div class="draft" aria-label="AI 草稿预览">
    <div
      :style="{
        position: 'relative',
        transformOrigin: 'top left',
        transform: 'scale(' + scale + ')',
        width: page.canvas.width + 'px',
        height: page.canvas.height + 'px',
        background: page.canvas.backgroundColor,
      }"
    >
      <div
        v-for="n in page.nodes"
        :key="n.id"
        :style="{
          position: 'absolute',
          left: n.layout.x + 'px',
          top: n.layout.y + 'px',
          width: n.layout.width + 'px',
          height: n.layout.height + 'px',
        }"
      >
        <component :is="getMaterialComponent(n.type)" :schema="n" />
      </div>
    </div>
  </div>
</template>
<style scoped>
.draft {
  overflow: hidden;
  height: 180px;
  flex: none;
  pointer-events: none;
}
</style>
