<script setup lang="ts">
import PageHeader from '../../components/PageHeader.vue';
import StatePanel from '../../components/StatePanel.vue';
import { Plus } from '@element-plus/icons-vue';
import { onMounted, ref } from 'vue';
import { call } from '../../api/http';

import type { Account, DeliveryState } from '../../api/contracts';
type Customer = Account & { customerName?: string };
const customers = ref<Customer[]>([]),
  offline = ref<Customer[]>([]),
  editing = ref<Partial<Customer> | null>(null),
  password = ref('');
const busy = ref(false),
  error = ref('');
async function load() {
  const state = await call<DeliveryState>('GET', '/admin/state');
  const names = new Map(state.tenants.map((t) => [t.id, t.name]));
  const describe = (user: Account) => ({ ...user, customerName: names.get(user.tenantId) });
  customers.value = state.users.filter((u) => u.role === 'customer').map(describe);
  offline.value = state.offlineCredentials.map(describe);
}
async function run(action?: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    if (action) {
      await action();
      close();
    }
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
function close() {
  password.value = '';
  editing.value = null;
  error.value = '';
}
function save() {
  const { id, username, customerName } = editing.value!;
  return id
    ? call('PATCH', `/admin/users/${id}`, { password: password.value })
    : call('POST', '/admin/users', { username, customerName, password: password.value });
}
onMounted(() => run());
</script>
<template>
  <PageHeader title="客户账号" description="管理在线访问权限，查看已配置的离线账号">
    <button v-if="!editing" class="control primary" @click="editing = {}">
      <Plus />
      创建在线账号
    </button>
  </PageHeader>
  <StatePanel v-if="error" kind="error" :message="error" />
  <form
    v-if="editing"
    action="/admin/users"
    method="post"
    class="panel"
    @submit.prevent="run(save)"
  >
    <div class="fields">
      <label for="customer">
        客户名称
        <input
          id="customer"
          v-model.trim="editing.customerName"
          name="customer"
          :readonly="!!editing.id"
          required
        />
      </label>
      <label for="login">
        客户账号
        <input
          id="login"
          v-model.trim="editing.username"
          :readonly="!!editing.id"
          name="username"
          autocomplete="username"
          required
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
        />
      </label>
      <label for="new-password">
        新密码（10–128 位）
        <input
          id="new-password"
          name="password"
          type="password"
          autocomplete="new-password"
          v-model="password"
          minlength="10"
          maxlength="128"
          required
        />
      </label>
    </div>
    <div class="toolbar">
      <button class="control primary" type="submit" :disabled="busy">
        {{ editing.id ? '重置密码并撤销已有会话' : '保存账号' }}
      </button>
      <button type="button" class="control" :disabled="busy" @click="close">取消</button>
    </div>
  </form>
  <section class="panel" v-loading="busy">
    <h2 id="customers">在线客户账号</h2>
    <div class="scroll-table" role="region" tabindex="0" aria-labelledby="customers">
      <table>
        <thead>
          <tr>
            <th>客户名称</th>
            <th>账号</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in customers" :key="u.id">
            <th scope="row">{{ u.customerName }}</th>
            <td>{{ u.username }}</td>
            <td>
              <el-tag :type="u.disabled ? 'info' : 'success'">
                {{ u.disabled ? '已停用' : '正常' }}
              </el-tag>
            </td>
            <td class="toolbar">
              <button class="control" :disabled="busy || !!editing" @click="editing = { ...u }">
                重置密码
              </button>
              <button
                class="control"
                :class="{ danger: !u.disabled }"
                :disabled="busy || !!editing"
                @click="run(() => call('PATCH', '/admin/users/' + u.id, { disabled: !u.disabled }))"
              >
                {{ u.disabled ? '启用' : '停用并注销会话' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <StatePanel v-if="!busy && !customers.length" kind="empty" message="暂无在线账号" />
    </div>
  </section>
  <section class="panel">
    <h2>离线客户账号</h2>
    <p>在客户交付向导中配置，在线账号停用不影响已分发的离线安装包。</p>
    <StatePanel v-if="!busy && !offline.length" kind="empty" message="暂无离线账号" />
    <div v-for="u in offline" :key="u.id" class="data-row">
      <span>{{ u.customerName }}</span>
      <code>{{ u.username }}</code>
    </div>
  </section>
</template>
