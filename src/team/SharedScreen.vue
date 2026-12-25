<script setup lang="ts">
import { useRoute } from 'vue-router'
import { api, team, teamUrl } from './api'
import ScreenRenderer from '@/components/ScreenRenderer/index.vue'

const route = useRoute()
const snapshot = shallowRef()
const token = ref('')
const error = ref('')
const busy = ref(false)
async function show() {
  if (!teamUrl || busy.value) return
  const id = route.params.id
  busy.value = true
  error.value = ''
  try {
    const result = await api('/published/' + id, undefined, 'GET', token.value || team.token)
    if (route.params.id === id) snapshot.value = result
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
watch(
  () => route.params.id,
  () => {
    snapshot.value = null
    if (team.token || token.value) void show()
  },
  { immediate: true },
)
</script>
<template>
  <main v-if="snapshot">
    <ScreenRenderer :page="snapshot.page" />
    <div class="stamp">
      {{ snapshot.cutoff }}
      <el-button
        link
        @click="
          snapshot = null
          show()
        "
        >刷新发布版</el-button
      >
    </div>
  </main>
  <main class="login" v-else>
    <form @submit.prevent="show">
      <h1>查看团队大屏</h1>
      <template v-if="teamUrl">
        <el-input type="password" v-model="token" placeholder="团队访问令牌" autocomplete="off" />
        <el-button type="primary" :loading="busy" native-type="submit">查看发布版</el-button>
        <p role="alert" v-if="error">{{ error }}</p>
      </template>
      <p v-else>未配置团队服务</p>
    </form>
  </main>
</template>
<style scoped>
.login {
  display: grid;
  place-items: center;
  min-height: 100vh;
  color: #ddeaf5;
  background: #0c1524;
}
form {
  width: min(90vw, 360px);
  display: grid;
  gap: 18px;
  padding: 32px;
  background: #142237;
  border-radius: 14px;
}
h1 {
  font-size: 20px;
  font-weight: 600;
}
.stamp {
  position: fixed;
  right: 12px;
  bottom: 8px;
  font-size: 12px;
  padding: 4px 10px;
  color: #b8cde2;
  background: #0c1524dd;
  border-radius: 6px;
}
</style>
