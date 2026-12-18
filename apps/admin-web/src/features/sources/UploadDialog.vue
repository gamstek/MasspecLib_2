<script setup lang="ts">
import type { ViewModel } from './useUpdates';

const props = defineProps<{
  model: Pick<
    ViewModel,
    'busy' | 'libraries' | 'uploading' | 'uploadTarget' | 'uploadStatus' | 'upload'
  >;
}>();
const { busy, libraries, uploading, uploadTarget, uploadStatus, upload } = props.model;
</script>
<template>
  <el-dialog
    v-model="uploading"
    title="上传文件并查重"
    width="min(600px,94vw)"
    append-to-body
    :close-on-click-modal="!busy"
    :show-close="!busy"
  >
    <p>
      选择目标数据库后上传 JSON（GNPS）、MGF 或 MSP 文件（最大 64
      MB）。文件先查重，加入待发布后仍需点击发布。
    </p>
    <el-select
      v-model="uploadTarget"
      style="width: 100%"
      placeholder="选择可编辑的目标数据库"
      :disabled="busy"
    >
      <el-option v-for="l in libraries" :key="l.libraryId" :value="l.libraryId" :label="l.title" />
    </el-select>
    <p v-if="uploadStatus">{{ uploadStatus }}</p>
    <template #footer>
      <el-button :disabled="busy" @click="uploading = false">取消</el-button>
      <el-button type="primary" :loading="busy" :disabled="busy || !uploadTarget" @click="upload">
        选择文件并查重
      </el-button>
    </template>
  </el-dialog>
</template>
<style scoped src="./sources.css"></style>
