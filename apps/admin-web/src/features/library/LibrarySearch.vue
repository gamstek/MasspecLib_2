<script setup lang="ts">
import { majorKey } from '@masspec/shared/fixedMajors.mjs';

interface Filters {
  polarity?: number;
  spectrumKind?: 'numeric' | 'image';
  categoryKey?: string;
}
defineProps<{
  advanced: boolean;
  busy: boolean;
  categories?: { category_code: string; category_name: string }[];
}>();
const emit = defineEmits(['submit', 'across']);
const term = defineModel<string>('term', { required: true });
const filters = defineModel<Filters>('filters', { required: true });
function reset() {
  term.value = '';
  filters.value = {};
  emit('submit');
}
</script>
<template>
  <div role="search">
    <form action="/" class="toolbar" @submit.prevent="emit('submit')">
      <label for="term">化合物</label>
      <input
        id="term"
        name="term"
        type="search"
        v-model="term"
        maxlength="200"
        placeholder="名称、CAS 或分子式"
      />
      <template v-if="advanced">
        <label for="polarity">极性</label>
        <select id="polarity" name="polarity" v-model="filters.polarity">
          <option :value="undefined">不限</option>
          <option :value="1">正离子</option>
          <option :value="0">负离子</option>
          <option :value="3">正负均有</option>
          <option :value="2">未注明</option>
        </select>
        <label for="spectrum-kind">谱图</label>
        <select id="spectrum-kind" name="kind" v-model="filters.spectrumKind">
          <option :value="undefined">不限</option>
          <option value="numeric">数值</option>
          <option value="image">图片</option>
        </select>
        <label for="major">类别</label>
        <select id="major" name="major" v-model="filters.categoryKey">
          <option :value="undefined">全部</option>
          <option v-for="c in categories" :key="c.category_code" :value="majorKey(c.category_code)">
            {{ c.category_name }}
          </option>
        </select>
      </template>
      <button type="submit" class="control primary" :disabled="busy">检索</button>
      <button type="button" class="control" :disabled="busy" @click="emit('across')">
        跨库检索
      </button>
      <button
        v-if="term || Object.values(filters).some((v) => v != null)"
        type="button"
        class="control"
        :disabled="busy"
        @click="reset"
      >
        重置
      </button>
    </form>
  </div>
</template>
