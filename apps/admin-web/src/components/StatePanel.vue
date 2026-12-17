<script setup lang="ts">
import { Warning, FolderOpened, CircleCheck, Loading } from '@element-plus/icons-vue';
const icons = { error: Warning, empty: FolderOpened, success: CircleCheck, loading: Loading };
defineProps<{ kind: keyof typeof icons; message: string }>();
</script>
<template>
  <div class="state-panel" :class="kind" :role="kind === 'error' ? 'alert' : 'status'">
    <component :is="icons[kind]" aria-hidden="true" />
    <span>{{ message }}</span>
    <slot />
  </div>
</template>
<style scoped>
.state-panel {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  padding: 12px 16px;
  margin-block: 12px;
  border-radius: 8px;
  color: var(--secondary);
  background: var(--canvas);
}
svg {
  width: 18px;
  height: 18px;
  flex: none;
}
span {
  overflow-wrap: anywhere;
}
.empty,
.loading {
  justify-content: center;
  min-height: 120px;
  margin: 0;
  background: transparent;
}
.error {
  color: #963c2e;
  background: #fff2ee;
}
.success {
  color: var(--accent);
  background: var(--selected);
}
@media (prefers-reduced-motion: no-preference) {
  .loading svg {
    animation: spin 1s linear infinite;
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
