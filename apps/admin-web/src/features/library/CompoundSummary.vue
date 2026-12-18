<script setup lang="ts">
import { computed } from 'vue';
import { CopyDocument, Collection } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { Compound } from '../../api/contracts';

const props = defineProps<{
  compound: Compound & { molecular_mass?: number | string; monoisotopic_mass?: number | string };
  library: string;
  recycled: boolean;
}>();
const name = computed(
  () =>
    props.compound.main_name || props.compound.name_zh || props.compound.name_en || '未命名化合物'
);
const identifiers = computed(() =>
  [
    { label: 'CAS 号', value: props.compound.cas },
    { label: '分子式', value: props.compound.formula },
    { label: '分子量', value: props.compound.molecular_mass },
    { label: '单同位素质量', value: props.compound.monoisotopic_mass }
  ].filter((item) => item.value != null && String(item.value).trim())
);
async function copyName() {
  try {
    await navigator.clipboard.writeText(name.value);
    ElMessage.success('已复制化合物名称');
  } catch {
    ElMessage.error('无法访问剪贴板，请选择名称后手动复制');
  }
}
</script>
<template>
  <header class="summary">
    <div class="source">
      <Collection aria-hidden="true" />
      {{ library }}
      <span v-if="recycled">回收站</span>
    </div>
    <div class="identity">
      <h1>{{ name }}</h1>
      <button type="button" class="control" @click="copyName">
        <CopyDocument aria-hidden="true" />
        复制名称
      </button>
    </div>
    <p v-if="compound.name_en && compound.name_en !== name">{{ compound.name_en }}</p>
    <dl v-if="identifiers.length">
      <div v-for="item in identifiers" :key="item.label">
        <dt>{{ item.label }}</dt>
        <dd>{{ item.value }}</dd>
      </div>
    </dl>
  </header>
</template>
<style scoped>
.summary {
  padding: clamp(16px, 2vw, 28px);
  border-bottom: 1px solid var(--border);
  overflow-wrap: anywhere;
}
.source,
.identity {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.source {
  font-size: 13px;
  color: var(--accent);
  font-weight: 500;
  margin-bottom: 8px;
}
.source span {
  color: #944518;
}
.identity {
  justify-content: space-between;
}
.identity h1 {
  flex: 1 1 240px;
  min-width: 0;
  font-size: clamp(22px, 1rem + 1vw, 30px);
  line-height: 1.35;
  margin: 0;
}
svg {
  width: 16px;
  height: 16px;
  flex: none;
}
p {
  margin: 4px 0 0;
  color: var(--secondary);
}
dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr));
  gap: 12px;
  margin: 20px 0 0;
}
dt {
  font-size: 13px;
  color: var(--muted);
}
dd {
  font:
    500 16px/1.5 ui-monospace,
    Consolas,
    monospace;
  margin: 4px 0 0;
}
</style>
