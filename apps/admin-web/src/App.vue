<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { account, restoreSession } from './api/http'
import { sourceDraft } from './features/sources/draft'
import AdminLayout from './layouts/AdminLayout.vue'
import LoginPage from './features/auth/LoginPage.vue'

const router = useRouter()
const status = ref<'loading'|'ready'|'error'>('loading')
async function initialize() {
  status.value = 'loading'
  try {
    await restoreSession()
    status.value='ready'
  } catch { status.value='error' }
}
onMounted(initialize)
watch(account, user => {
  if (!user) {
    sourceDraft.value=null
    router.replace('/library')
  }
})
</script>
<template>
  <main v-if="status!=='ready'" class="connecting" role="status">
    <span v-if="status==='loading'">正在验证登录状态…</span>
    <template v-else>暂时无法连接谱库服务<button class="control" @click="initialize">重试</button></template>
  </main>
  <AdminLayout v-else-if="account" />
  <LoginPage v-else />
</template>
<style scoped>.connecting{display:flex;align-items:center;justify-content:center;gap:12px;min-height:100dvh;color:var(--secondary)}</style>
