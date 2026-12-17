<script setup lang="ts">
import { displayTime } from './release';
import type { ViewModel } from './useDelivery';

const props = defineProps<{
  model: Pick<ViewModel, 'schema' | 'configView' | 'accessLabel' | 'groupNames'>;
}>();
const { schema, configView, accessLabel, groupNames } = props.model;
</script>
<template>
  <el-dialog
    :model-value="!!configView"
    title="交付配置"
    width="850px"
    @close="configView = undefined"
  >
    <template v-if="configView">
      <el-descriptions :column="2" border>
        <el-descriptions-item label="客户名称">
          {{ configView.customerName }}
        </el-descriptions-item>
        <el-descriptions-item label="交付时间">
          {{ displayTime(configView) }}
        </el-descriptions-item>
        <el-descriptions-item label="有效期">
          {{ configView.expiresAt || '长期' }}
        </el-descriptions-item>
        <el-descriptions-item label="登录方式">
          {{ accessLabel(configView.access?.mode) }}
        </el-descriptions-item>
        <el-descriptions-item label="修订标识">{{ configView.revision }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{ configView.notes || '—' }}</el-descriptions-item>
      </el-descriptions>
      <h3>数据范围</h3>
      <p v-for="selected in configView.selections" :key="selected.libraryId">
        {{ selected.displayName }} · {{ selected.keyword || '不限文字' }} ·
        {{
          selected.onlySelected ? `指定 ${selected.compoundIds?.length || 0} 条` : '符合筛选的记录'
        }}
      </p>
      <h3>字段与功能</h3>
      <p v-for="(keys, group) in configView.policy.fields" :key="group">
        {{ groupNames[group] }}：{{
          (keys as string[]).map((k) => schema.fields[group]?.[k] || k).join('、') || '不交付'
        }}
      </p>
      <p>
        {{
          Object.keys(configView.policy.features)
            .filter((k) => configView.policy.features[k])
            .map((k) => schema.featureLabels[k])
            .join('、')
        }}
      </p>
    </template>
  </el-dialog>
</template>
<style scoped src="./delivery.css"></style>
