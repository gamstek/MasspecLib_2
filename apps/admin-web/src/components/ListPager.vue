<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue';
const props = withDefaults(
  defineProps<{ total: number; page: number; pageSize?: number; busy?: boolean }>(),
  { pageSize: 50 }
);
const emit = defineEmits<{ change: [page: number] }>();
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
</script>
<template>
  <nav class="pager" aria-label="检索结果分页">
    <span role="status">共 {{ total.toLocaleString() }} 条</span>
    <button
      type="button"
      class="control"
      aria-label="上一页"
      :disabled="busy || page <= 1"
      @click="emit('change', page - 1)"
    >
      <ArrowLeft />
    </button>
    <span>第 {{ page }} / {{ pages.toLocaleString() }} 页</span>
    <button
      type="button"
      class="control"
      aria-label="下一页"
      :disabled="busy || page >= pages"
      @click="emit('change', page + 1)"
    >
      <ArrowRight />
    </button>
  </nav>
</template>
<style scoped>
.pager {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--secondary);
}
span:first-child {
  margin-right: auto;
}
svg {
  width: 14px;
  height: 14px;
}
.control {
  padding: 8px;
}
</style>
