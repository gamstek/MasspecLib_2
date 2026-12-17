<script setup lang="ts">
import type { ViewModel } from './useUpdates';

const props = defineProps<{
  model: Pick<
    ViewModel,
    | 'adding'
    | 'busy'
    | 'libraries'
    | 'sourceId'
    | 'scope'
    | 'libraryId'
    | 'source'
    | 'automaticSources'
    | 'supported'
    | 'archive'
    | 'editingSource'
    | 'scopedSource'
    | 'selectedScopes'
    | 'resetScope'
    | 'configure'
  >;
}>();
const {
  adding,
  busy,
  libraries,
  sourceId,
  scope,
  libraryId,
  source,
  automaticSources,
  supported,
  archive,
  editingSource,
  scopedSource,
  selectedScopes,
  resetScope,
  configure
} = props.model;
</script>
<template>
  <el-dialog
    v-model="adding"
    :title="editingSource ? '设置数据源更新' : '添加来源'"
    width="min(650px,94vw)"
    append-to-body
  >
    <el-form label-position="top">
      <el-form-item label="来源">
        <el-select
          v-model="sourceId"
          filterable
          style="width: 100%"
          :disabled="!!editingSource || !!scopedSource"
          @change="resetScope"
        >
          <el-option v-for="s in automaticSources" :key="s.id" :value="s.id" :label="s.name" />
        </el-select>
      </el-form-item>
      <template v-if="supported">
        <el-form-item
          :label="source?.adapter === 'massbank' ? '贡献机构目录（如 AAFC）' : '更新范围'"
        >
          <el-input
            v-if="source?.adapter === 'massbank'"
            v-model="scope"
            :disabled="!!editingSource?.scope"
          />
          <el-select
            v-else
            v-model="scope"
            :disabled="
              !!editingSource?.scope &&
              selectedScopes.some((item) => item.id === editingSource?.scope)
            "
          >
            <el-option v-for="s in selectedScopes" :key="s.id" :value="s.id" :label="s.label" />
          </el-select>
          <small v-if="source?.pinned">按当前指定的发布附件检查</small>
        </el-form-item>
        <el-form-item v-if="!archive" label="目标数据库">
          <el-select
            v-model="libraryId"
            :disabled="!!editingSource?.libraryId"
            style="width: 100%"
            placeholder="选择目标服务器文件库"
          >
            <el-option
              v-for="l in libraries"
              :key="l.libraryId"
              :value="l.libraryId"
              :label="l.title"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检查时间">每月 15 日 03:00（北京时间）</el-form-item>
      </template>
      <el-alert
        v-else
        :title="`此来源暂未接通自动下载。官网 ${source?.url || ''}`"
        type="info"
        :closable="false"
      />
    </el-form>
    <template #footer>
      <el-button @click="adding = false">取消</el-button>
      <el-button
        v-if="supported"
        type="primary"
        :disabled="busy || !scope || (!archive && !libraryId)"
        :loading="busy"
        @click="configure"
      >
        {{ editingSource ? '保存' : '添加任务' }}
      </el-button>
    </template>
  </el-dialog>
</template>
<style scoped src="./sources.css"></style>
