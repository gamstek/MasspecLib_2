<script setup lang="ts">
import { computed, shallowRef, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue';
import DeliveryRecord from '@masspec/spectrum-ui/DeliveryRecord.vue';
import { librariesApi } from '../../api/libraries';
import CompoundSummary from './CompoundSummary.vue';
import StatePanel from '../../components/StatePanel.vue';

const route = useRoute();
const detail = shallowRef<Awaited<ReturnType<typeof librariesApi.detail>>>();
const error = ref('');
const retry = ref(0);
const list = computed(() => ({
  path: '/library',
  query: { ...route.query, library: String(route.params.libraryId) }
}));
watch(
  [() => route.fullPath, retry],
  async (_, __, invalidate) => {
    let stale = false;
    invalidate(() => {
      stale = true;
    });
    detail.value = undefined;
    error.value = '';
    const id = Number(route.params.id);
    const libraryId = String(route.params.libraryId);
    if (!Number.isSafeInteger(id) || id < 1 || !libraryId.startsWith('file:')) {
      error.value = '详情地址无效，请返回列表重新选择化合物';
      return;
    }
    try {
      const data = await librariesApi.detail({ libraryId, id, trash: route.query.trash === '1' });
      if (!stale)
        detail.value = {
          ...data,
          record: {
            ms: [],
            lc: [],
            spectra: [],
            chromatograms: [],
            checks: [],
            experiments: [],
            ...data.record
          }
        };
    } catch (e) {
      if (!stale) error.value = e instanceof Error ? e.message : '无法加载化合物详情';
    }
  },
  { immediate: true }
);
</script>
<template>
  <div class="compound-page">
    <div class="pathbar">
      <nav aria-label="当前位置">
        <ol>
          <li><RouterLink :to="list">谱库工作台</RouterLink></li>
          <li>
            <ArrowRight aria-hidden="true" />
            <RouterLink :to="route.fullPath" aria-current="page">化合物详情</RouterLink>
          </li>
        </ol>
      </nav>
      <RouterLink :to="list" class="control">
        <ArrowLeft aria-hidden="true" />
        返回列表
      </RouterLink>
    </div>
    <StatePanel v-if="error" kind="error" :message="error">
      <button class="control" @click="retry++">重试</button>
    </StatePanel>
    <StatePanel v-else-if="!detail" kind="loading" message="正在读取化合物与谱图…" />
    <article v-else class="panel compound-sheet">
      <CompoundSummary
        :compound="detail.record.compound"
        :library="detail.record.sourceTitle || detail.manifest.title"
        :recycled="route.query.trash === '1'"
      />
      <DeliveryRecord :record="detail.record" :manifest="detail.manifest" preview workspace />
    </article>
  </div>
</template>
<style scoped>
.pathbar,
ol,
li {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.pathbar {
  justify-content: space-between;
  margin-bottom: 16px;
}
ol {
  list-style: none;
  margin: 0;
  padding: 0;
}
.pathbar a {
  text-decoration: none;
}
.pathbar a:hover,
.pathbar a:focus-visible {
  text-decoration: underline;
}
.pathbar svg {
  height: 14px;
  width: 14px;
  color: var(--muted);
}
a[aria-current] {
  color: var(--ink);
  font-weight: 600;
}
.compound-sheet {
  margin: 0;
  padding: 0;
  overflow: hidden;
  container-type: inline-size;
}
.compound-sheet :deep(.delivery-detail) {
  height: auto;
  display: block;
  padding: 0 clamp(16px, 2vw, 28px) 20px;
}
.compound-sheet :deep(.delivery-detail-tabs) {
  display: block;
}
.compound-sheet :deep(.delivery-detail-tabs > .el-tabs__content) {
  padding: 20px 0 0;
  overflow: visible;
}
.compound-sheet :deep(.el-tabs__item) {
  height: 52px;
  font-size: 14px;
  font-weight: 500;
}
.compound-sheet :deep(.field-grid) {
  display: grid;
  grid-template-columns: minmax(104px, 18%) minmax(0, 1fr);
  margin: 0;
  gap: 0;
  line-height: 1.65;
  font-size: 14px;
}
.compound-sheet :deep(.field-grid > *) {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  word-break: normal;
  overflow-wrap: anywhere;
}
.compound-sheet :deep(dt) {
  color: var(--secondary);
  background: var(--canvas);
}
.compound-sheet :deep(h3) {
  margin: 24px 0 12px;
  font-size: 16px;
  color: var(--ink);
}
.compound-sheet :deep(.record-card) {
  border: 1px solid var(--border);
  box-shadow: none;
  border-radius: 10px;
  margin: 16px 0;
}
.compound-sheet :deep(.el-card__header) {
  background: var(--canvas);
  color: var(--ink);
}
.compound-sheet :deep(.structure) {
  display: block;
  margin: 20px auto;
}
.compound-sheet :deep(.el-tab-pane) {
  min-width: 0;
  overflow-wrap: anywhere;
}
.compound-sheet :deep(.el-tag) {
  white-space: normal;
  height: auto;
  line-height: 1.6;
  max-width: 100%;
}
@container (max-width:540px) {
  .compound-sheet :deep(.field-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
  .compound-sheet :deep(dt) {
    padding: 8px 0 0;
    background: none;
    border: none;
  }
  .compound-sheet :deep(dd) {
    padding: 4px 0 12px;
  }
}
</style>
