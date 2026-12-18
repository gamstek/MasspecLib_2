<script setup lang="ts">
import { ref, onUnmounted } from 'vue';
import { ElMessage } from 'element-plus';
import { call } from '../../api/http';
import { displayTime } from './release';
const credentialPasswordVisible = ref(false);
const credentialOpen = ref(false),
  credentialBusy = ref(false),
  credentialResult = ref<any>(),
  credentialKind = ref('online'),
  administratorPassword = ref(''),
  credentialRelease = ref<any>();
let credentialTimer: ReturnType<typeof setTimeout> | undefined;
function clearCredentialView(): void {
  credentialPasswordVisible.value = false;
  clearTimeout(credentialTimer);
  credentialResult.value = undefined;
  administratorPassword.value = '';
}
function openCredentials(release: any): void {
  clearCredentialView();
  credentialRelease.value = release;
  credentialKind.value = release.access?.mode === 'offline' ? 'offline' : 'online';
  credentialOpen.value = true;
}
async function revealCredentials(): Promise<void> {
  if (credentialBusy.value) return;
  credentialBusy.value = true;
  const releaseId = credentialRelease.value?.id,
    kind = credentialKind.value;
  try {
    const result = await call('POST', '/admin/view-credentials', {
      releaseId,
      kind,
      currentPassword: administratorPassword.value
    });
    if (
      !credentialOpen.value ||
      credentialRelease.value?.id !== releaseId ||
      credentialKind.value !== kind
    )
      return;
    credentialResult.value = result;
    credentialTimer = setTimeout(clearCredentialView, 60000);
  } catch (e) {
    ElMessage.error(String(e));
  } finally {
    administratorPassword.value = '';
    credentialBusy.value = false;
  }
}
async function copyCredential(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    ElMessage.success('已复制');
  } catch (e) {
    ElMessage.error(String(e));
  }
}
onUnmounted(clearCredentialView);
defineExpose({ open: openCredentials });
</script>
<template>
  <el-dialog
    v-model="credentialOpen"
    class="credential-dialog"
    title="客户登录凭据"
    width="560px"
    :close-on-click-modal="false"
    @closed="clearCredentialView"
  >
    <p>
      {{ credentialRelease?.title }} ·
      {{ credentialRelease ? displayTime(credentialRelease) : '' }}
    </p>
    <el-radio-group
      v-if="credentialRelease?.access?.mode !== 'offline'"
      v-model="credentialKind"
      @change="clearCredentialView"
    >
      <el-radio value="online" :disabled="!credentialRelease?.access?.userId">在线账号</el-radio>
      <el-radio value="offline" :disabled="!credentialRelease?.access?.offlineCredentialId">
        安装包本地账号
      </el-radio>
    </el-radio-group>
    <template v-if="!credentialResult">
      <el-form label-position="top">
        <el-form-item label="再次输入管理员密码">
          <el-input
            v-model="administratorPassword"
            type="password"
            show-password
            autocomplete="current-password"
            @keyup.enter="revealCredentials"
          />
        </el-form-item>
      </el-form>
      <el-button
        type="primary"
        :loading="credentialBusy"
        :disabled="!administratorPassword"
        @click="revealCredentials"
      >
        验证并查看
      </el-button>
    </template>
    <template v-else>
      <el-form label-position="top">
        <el-form-item label="客户账号">
          <el-input :model-value="credentialResult.username" readonly>
            <template #append>
              <el-button @click="copyCredential(credentialResult.username)">复制</el-button>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="客户密码">
          <el-input
            :model-value="credentialResult.password"
            :type="credentialPasswordVisible ? 'text' : 'password'"
            readonly
          >
            <template #append>
              <el-button @click="copyCredential(credentialResult.password)">复制</el-button>
            </template>
          </el-input>
        </el-form-item>
      </el-form>
      <el-checkbox v-model="credentialPasswordVisible">显示客户密码</el-checkbox>
    </template>
    <el-alert
      title="凭据默认遮挡，60秒后清除显示；查看操作会记录审计。旧账号未加密留存的密码只能重新设置。"
      type="info"
      :closable="false"
    />
    <template #footer>
      <el-button
        @click="
          () => {
            credentialOpen = false;
            clearCredentialView();
          }
        "
      >
        关闭
      </el-button>
    </template>
  </el-dialog>
</template>
