<script setup lang="ts">
import PageHeader from '../../components/PageHeader.vue';
import StatePanel from '../../components/StatePanel.vue';
import { Refresh, Download } from '@element-plus/icons-vue';
import { computed } from 'vue';
import { ref, onMounted, onUnmounted } from 'vue';
import { call, downloadInstaller } from '../../api/http';
const active = ref(''),
  percent = ref(),
  message = ref('');
import type { DeliveryState } from '../../api/contracts';
async function download(id: string) {
  if (active.value) return;
  active.value = id;
  percent.value = undefined;
  message.value = '正在生成客户安装包…';
  error.value = '';
  try {
    const sha = await downloadInstaller(id, (value) => {
      percent.value = value;
      message.value = `下载中 ${value}%`;
    });
    message.value = '下载已提交，SHA-256：' + sha;
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    message.value = '';
  } finally {
    active.value = '';
  }
}
const state = ref<Pick<DeliveryState, 'jobs' | 'events' | 'users' | 'releases'>>({
    jobs: [],
    events: [],
    users: [],
    releases: []
  }),
  error = ref(''),
  busy = ref(false);
let interval: ReturnType<typeof setInterval>;
async function refresh() {
  if (busy.value) return;
  busy.value = true;
  try {
    state.value = await call('GET', '/admin/state');
    error.value = '';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
onMounted(() => {
  refresh();
  interval = setInterval(() => {
    if (state.value.jobs.some((j) => j.state === 'building')) refresh();
  }, 4000);
});
onUnmounted(() => clearInterval(interval));
const packages = computed(() =>
  state.value.releases.filter((r) => r.state === 'published' && r.access?.mode === 'offline')
);
const actionNames: Record<string, string> = {
  login: '登录',
  logout: '退出登录',
  'create-user': '创建账号',
  'update-user': '更新账号',
  'change-password': '修改密码',
  'build-release': '生成交付',
  'publish-release': '发布交付',
  'add-group-members': '加入分组',
  'package-complete': '生成安装包',
  'lds-update': '编辑记录',
  'lds-delete': '移入回收站',
  'lds-restore': '恢复记录',
  'lds-assign': '调整分类',
  'create-import-file-library': '导入新库'
};
</script>
<template>
  <PageHeader title="任务与审计" description="生成客户安装包，跟踪交付进度和操作记录">
    <button class="control" :disabled="busy" @click="refresh">
      <Refresh />
      刷新
    </button>
  </PageHeader>
  <StatePanel v-if="error" kind="error" :message="error" />
  <section class="panel">
    <h2>已发布的离线安装包</h2>
    <p role="status" style="overflow-wrap: anywhere">{{ message }}</p>
    <progress v-if="active" aria-label="客户安装包下载" :value="percent" max="100"></progress>
    <StatePanel v-if="!busy && !packages.length" kind="empty" message="暂无已发布的离线版本" />
    <div class="data-row" v-for="r in packages" :key="r.id">
      <span>{{ r.title }} · {{ r.version }} · {{ r.total }} 条</span>
      <button class="control" :disabled="!!active" @click="download(r.id)">
        <Download />
        生成并下载 MSI
      </button>
    </div>
  </section>
  <div class="panel">
    <h2>交付任务</h2>
    <StatePanel
      v-if="!busy && !state.jobs.length"
      kind="empty"
      message="当前服务进程暂无交付任务"
    />
    <p class="data-row" v-for="job in state.jobs" :key="job.id">
      {{ new Date(job.createdAt).toLocaleString() }} ·
      {{ { ready: '已完成', building: '生成中', failed: '失败' }[job.state] }} · {{ job.count }} 条
      {{ job.error }}
    </p>
  </div>
  <section class="panel">
    <h2 id="audit">最近 200 条操作</h2>
    <div class="scroll-table audit" tabindex="0" role="region" aria-labelledby="audit">
      <table>
        <thead>
          <tr>
            <th>时间</th>
            <th>账号</th>
            <th>操作</th>
            <th>对象</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in state.events" :key="e.id">
            <th scope="row">{{ new Date(e.at).toLocaleString() }}</th>
            <td>{{ state.users.find((u) => u.id === e.actor)?.username || e.actor }}</td>
            <td :title="e.action">{{ actionNames[e.action] || e.action }}</td>
            <td>{{ e.target }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
<style scoped>
.audit td:last-child {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-width: 180px;
  max-width: 440px;
}
progress {
  width: 100%;
  accent-color: var(--accent);
}
</style>
