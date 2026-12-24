<script setup lang="ts">
import { Icon } from '@iconify/vue'
import DraftPreview from './components/DraftPreview.vue'
import MessageList from './components/MessageList.vue'
import { useScreenAgent } from './useScreenAgent'
const message = ref('')
const {
  preview,
  submit,
  stop: onStop,
  clearHistory: onDelete,
  messages,
  values,
  isLoading,
} = useScreenAgent()
const editPlan = computed(() => values.value.editPlan ?? [])
const showStep = computed(() => editPlan.value.length > 0)
function onSubmit() {
  if (!message.value.trim() || isLoading.value) return
  void submit(message.value)
  message.value = ''
}
function onkeydown(e: KeyboardEvent) {
  if (e.isComposing || e.shiftKey) return
  e.preventDefault()
  onSubmit()
}
</script>

<template>
  <div class="ai-panel h-full select-text">
    <div class="p-20 h-full flex flex-col">
      <span title="删除当前对话" class="cursor-pointer translate-z-1" @click="onDelete">
        <Icon icon="ant-design:delete-outlined"></Icon>
      </span>

      <MessageList
        class="message-list flex-1"
        :messages="messages"
        :isLoading="isLoading"
      ></MessageList>
      <DraftPreview v-if="preview" :page="preview" />
      <el-collapse v-if="showStep">
        <el-collapse-item>
          <template #title>任务进度</template>
          <el-steps direction="vertical" :active="values.currentTaskIndex" finishStatus="success">
            <el-step v-for="(task, index) in editPlan" :key="index" :title="task.title"></el-step>
          </el-steps>
        </el-collapse-item>
      </el-collapse>
      <footer class="flex flex-col flex-none gap-10">
        <el-input type="textarea" :rows="4" v-model="message" @keydown.enter="onkeydown"></el-input>
        <el-button v-if="!isLoading" type="primary" @click="onSubmit" :loading="isLoading"
          >发送</el-button
        >
        <el-button v-else type="danger" @click="onStop">停止</el-button>
      </footer>
    </div>
  </div>
</template>

<style scoped lang="scss">
.ai-panel {
  background: bg-mix(40);
}
</style>
