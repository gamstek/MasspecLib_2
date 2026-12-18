<script setup lang="ts">
import type { SearchResult } from '../../api/contracts';
import StatePanel from '../../components/StatePanel.vue';
import { useRoute } from 'vue-router';
import { onActivated, ref, watch } from 'vue';
const props = defineProps<{
  libraryId: string;
  result: SearchResult;
  writable: boolean;
  trash: boolean;
}>();
const route = useRoute();
const scroll = ref<HTMLDivElement>();
let offset = 0;
function locationFor(id: number) {
  return {
    name: '化合物详情',
    params: { libraryId: props.libraryId, id },
    query: { ...route.query, library: props.libraryId, trash: props.trash ? '1' : undefined }
  };
}
watch(
  () => props.result,
  () => {
    offset = 0;
    scroll.value?.scrollTo(0, 0);
  }
);
onActivated(() => scroll.value?.scrollTo(0, offset));
const selected = defineModel<number[]>({ required: true });
const emit = defineEmits<{ edit: [id: number] }>();
</script>
<template>
  <div
    class="scroll-table"
    ref="scroll"
    @scroll="offset = scroll?.scrollTop || 0"
    role="region"
    tabindex="0"
    aria-label="化合物检索结果"
  >
    <table>
      <thead>
        <tr>
          <th scope="col">化合物名称</th>
          <th scope="col">英文名</th>
          <th scope="col">CAS</th>
          <th scope="col">分子式</th>
          <th scope="col">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in result.rows" :key="row.id">
          <th scope="row">
            <input
              type="checkbox"
              v-model="selected"
              :value="Number(row.id)"
              :aria-label="`选择 ${row.main_name}`"
            />
            <RouterLink :to="locationFor(row.id)">
              {{ row.main_name || row.name_zh || row.name_en || '未命名化合物' }}
            </RouterLink>
          </th>
          <td>{{ row.name_en || '—' }}</td>
          <td>{{ row.cas || '—' }}</td>
          <td>{{ row.formula || '—' }}</td>
          <td>
            <RouterLink class="control" :to="locationFor(row.id)">查看详情</RouterLink>
            <button v-if="writable && !trash" class="control" @click="emit('edit', row.id)">
              编辑
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <StatePanel v-if="!result.total" kind="empty" message="没有匹配记录，请调整关键词或筛选条件" />
  </div>
</template>
<style scoped>
a {
  text-decoration: none;
}
th a {
  color: var(--ink);
  margin-left: 8px;
}
a:hover,
a:focus-visible {
  color: var(--accent);
  text-decoration: underline;
}
input {
  vertical-align: middle;
  width: 16px;
  height: 16px;
}
td:last-child {
  width: 1%;
}
</style>
