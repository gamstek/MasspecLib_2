<script setup lang="ts">
import type { ViewModel } from './useDelivery';

import DeliveryRecord from '@masspec/spectrum-ui/DeliveryRecord.vue';

import FlatFieldsTable from '@masspec/spectrum-ui/FlatFieldsTable.vue';

import { detailManifest } from '@masspec/shared/displayLayout.mjs';
const props = defineProps<{
  model: Pick<
    ViewModel,
    | 'busy'
    | 'state'
    | 'preview'
    | 'previewRows'
    | 'previewRecord'
    | 'previewColumns'
    | 'previewGeneration'
    | 'tenantName'
    | 'openPreviewRecord'
    | 'publishRelease'
  >;
}>();
const {
  busy,
  state,
  preview,
  previewRows,
  previewRecord,
  previewColumns,
  previewGeneration,
  tenantName,
  openPreviewRecord,
  publishRelease
} = props.model;
</script>
<template>
  <el-dialog
    :model-value="!!preview"
    title="客户界面预览"
    fullscreen
    @close="
      () => {
        preview = undefined;
        previewRecord = undefined;
        ++previewGeneration;
      }
    "
  >
    <div v-if="preview" class="preview-workspace">
      <div class="preview-actions">
        <span>预览前100条；交付版本包含完整已选范围。</span>
        <el-button
          v-if="state.releases.some((r: any) => r.id === preview.id && r.state === 'draft')"
          type="primary"
          :loading="busy"
          @click="publishRelease(state.releases.find((r: any) => r.id === preview.id))"
        >
          确认发布交付版本
        </el-button>
      </div>
      <DeliveryRecord
        v-if="previewRecord"
        :record="previewRecord"
        :manifest="detailManifest(preview)"
        preview
        @close="previewRecord = undefined"
      />
      <template v-else>
        <h2>{{ preview.title }} · {{ preview.version }}</h2>
        <p>
          {{ tenantName(preview.tenantId) }} · 共
          {{ preview.total }} 个化合物，预览前100条。生成客户软件后只显示此客户获授权的数据。
        </p>
        <p>
          关联内容：{{
            Object.entries(preview.contents || {})
              .map(
                ([k, v]) =>
                  `${({ compounds: '化合物', ms: '质谱方法', lc: '液相方法', spectra: '谱图', chromatograms: '色谱', experiments: '测定结果' } as any)[k] || k}：${v}`
              )
              .join('；')
          }}
        </p>
        <FlatFieldsTable
          v-if="
            preview.policy.presentation?.mode === 'table' ||
            preview.policy.presentation?.listFields?.length
          "
          :details="preview.policy.presentation?.mode !== 'table'"
          @open="openPreviewRecord"
          :records="previewRows"
          :manifest="preview"
        />
        <el-table v-else :data="previewRows" @row-dblclick="openPreviewRecord">
          <el-table-column
            v-for="k in previewColumns"
            :key="k"
            :label="preview.fieldLabels?.compound?.[k] || k"
          >
            <template #default="s">{{ s.row.compound[k] }}</template>
          </el-table-column>
          <el-table-column prop="sourceTitle" label="数据来源" />
          <el-table-column label="操作">
            <template #default="s">
              <el-button link @click="openPreviewRecord(s.row)">查看详情</el-button>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </el-dialog>
</template>
<style scoped src="./delivery.css"></style>
