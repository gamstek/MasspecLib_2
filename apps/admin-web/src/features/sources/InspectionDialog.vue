<script setup lang="ts">
import type { ViewModel } from './useUpdates';

const props = defineProps<{
  model: Pick<
    ViewModel,
    | 'selection'
    | 'inspecting'
    | 'inspection'
    | 'inspectionRow'
    | 'resetInspectionScroll'
    | 'toggleInspectionSelection'
    | 'eligible'
    | 'reviewSelectable'
  >;
}>();
const {
  selection,
  inspecting,
  inspection,
  inspectionRow,
  resetInspectionScroll,
  toggleInspectionSelection,
  eligible,
  reviewSelectable
} = props.model;
</script>
<template>
  <el-dialog
    v-model="inspecting"
    class="source-inspection-dialog"
    title="来源与正式记录核对"
    width="min(1000px,94vw)"
    top="4vh"
    append-to-body
    @opened="resetInspectionScroll"
  >
    <p>{{ inspection?.note }}</p>
    <el-alert
      v-if="inspectionRow && reviewSelectable(inspectionRow)"
      title="请确认当前正式记录与上游记录后，再选择加入待发布。"
      type="warning"
      :closable="false"
    />
    <el-tabs>
      <el-tab-pane label="上游新记录">
        <pre>{{ JSON.stringify(inspection?.upstream, null, 2) }}</pre>
      </el-tab-pane>
      <el-tab-pane label="历史导入原文">
        <pre>{{ JSON.stringify(inspection?.previous, null, 2) }}</pre>
      </el-tab-pane>
      <el-tab-pane label="当前正式记录">
        <pre>{{ JSON.stringify(inspection?.current, null, 2) }}</pre>
      </el-tab-pane>
    </el-tabs>
    <template #footer>
      <el-button @click="inspecting = false">关闭</el-button>
      <el-button
        v-if="inspectionRow && (eligible(inspectionRow) || reviewSelectable(inspectionRow))"
        type="primary"
        @click="toggleInspectionSelection"
      >
        {{
          selection.includes(inspectionRow.accession)
            ? '取消选择'
            : reviewSelectable(inspectionRow)
              ? '确认并选择'
              : '选择此谱图'
        }}
      </el-button>
    </template>
  </el-dialog>
</template>
<style scoped src="./sources.css"></style>
