<script setup lang="ts">
import { ref, computed } from 'vue';
import template from '../../../../../谱图批量导入模板.xlsx?url';
import type { ImportRow } from './import';
type Method = Record<string, unknown>;
const props = defineProps<{
  mode: string;
  record?: { compound: Record<string, string>; ms: Method[]; lc: Method[] };
  title?: string;
}>();
function addMethod(items: Method[]) {
  items.push({ id: crypto.randomUUID() });
}
const emit = defineEmits(['stage', 'cancel']);
const name = ref(''),
  error = ref(''),
  busy = ref(false),
  records = ref<ImportRow[]>([]);
const importing = computed(() => ['导入新库', '批量导入'].includes(props.mode));
const compound = ref<Record<string, string>>({ main_name: '', name_en: '', formula: '', cas: '' });
for (const key of Object.keys(compound.value))
  compound.value[key] = props.record?.compound?.[key] ?? '';
const methods = ref(structuredClone(props.record?.ms ?? []));
const liquid = ref(structuredClone(props.record?.lc ?? []));
const groups = [
  { name: '质谱方法', items: methods.value, fields: { q1: 'Q1', q3: 'Q3', ce: '碰撞能量' } },
  { name: '液相方法', items: liquid.value, fields: { retention_time: '保留时间' } }
];
async function read(event: Event) {
  records.value = [];
  error.value = '';
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    if (file.size > 32 * 1024 * 1024) throw Error('文件超过 32 MB，请分批导入');
    const { parseWorkbook } = await import('./import');
    records.value = parseWorkbook(await file.arrayBuffer());
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
async function submit() {
  if (busy.value) return;
  busy.value = true;
  try {
    if (importing.value) {
      if (!records.value.length) throw Error('请先选择有效的谱图模板');
      const bytes = new TextEncoder().encode(JSON.stringify(records.value));
      if (bytes.length > 63 * 1024 * 1024) throw Error('解析后的数据超过 63 MB，请分批导入');
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join(
        ''
      );
      const extra =
        props.mode === '导入新库'
          ? { id: crypto.randomUUID(), title: name.value.trim() }
          : { action: 'import' };
      emit('stage', { ...extra, records: records.value, hash });
    } else {
      const record: { compound: Record<string, string>; ms?: Method[]; lc?: Method[] } = {
        compound: compound.value
      };
      for (const [key, items] of [
        ['ms', methods.value],
        ['lc', liquid.value]
      ] as const) {
        if (JSON.stringify(items) !== JSON.stringify(props.record?.[key] ?? []))
          record[key] = items.map((row) =>
            Object.fromEntries(Object.entries(row).filter(([, value]) => value !== ''))
          );
      }
      emit('stage', { action: props.record ? 'update' : 'create', record });
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <form class="panel" method="post" action="/" @submit.prevent="submit">
    <h2>{{ mode }} · {{ mode === '导入新库' ? '独立管理库' : title }}</h2>
    <template v-if="importing">
      <a :href="template" download="谱图批量导入模板.xlsx">下载谱图批量导入模板</a>
      <div class="fields">
        <label v-if="mode === '导入新库'" for="lib-name">
          新库名称
          <input id="lib-name" name="library" v-model.trim="name" required maxlength="120" />
        </label>
        <label for="workbook">
          Excel 文件
          <input
            id="workbook"
            name="workbook"
            type="file"
            accept=".xlsx"
            required
            :disabled="busy"
            @change="read"
          />
        </label>
      </div>
      <p role="status" v-if="records.length">
        {{ records.length }} 个化合物，{{ records.reduce((n, r) => n + r.spectra.length, 0) }}
        张谱图。按名称与 CAS 合并同批谱图。
      </p>
    </template>
    <template v-else>
      <div class="fields">
        <label
          v-for="(label, key) in {
            main_name: '化合物名称（必填）',
            name_en: '英文名',
            cas: 'CAS',
            formula: '分子式'
          }"
          :key="key"
          :for="key"
        >
          {{ label }}
          <input
            :id="key"
            :name="key"
            v-model.trim="compound[key]"
            :required="key === 'main_name'"
          />
        </label>
      </div>
      <section v-for="group in groups" :key="group.name">
        <div class="toolbar">
          <h3>{{ group.name }}</h3>
          <button type="button" class="control" @click="addMethod(group.items)">
            添加{{ group.name }}
          </button>
        </div>
        <div class="fields" v-for="(m, i) in group.items" :key="i">
          <label v-for="(label, key) in group.fields" :key="key" :for="key + i">
            {{ label }} {{ i + 1 }}
            <input type="number" step="any" :name="key + i" :id="key + i" v-model.number="m[key]" />
          </label>
          <label v-if="group.name === '质谱方法'" :for="'ion' + i">
            极性
            <select :id="'ion' + i" :name="'ion' + i" v-model="m.polarity">
              <option :value="null">未注明</option>
              <option :value="1">正离子</option>
              <option :value="0">负离子</option>
            </select>
          </label>
        </div>
      </section>
    </template>
    <p class="problem" role="alert">{{ error }}</p>
    <div class="toolbar">
      <button type="submit" class="control primary" :disabled="busy">核对变更</button>
      <button type="button" class="control" :disabled="busy" @click="emit('cancel')">取消</button>
    </div>
  </form>
</template>
