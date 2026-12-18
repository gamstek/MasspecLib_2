<script setup lang="ts">
import { useUpdates } from './useUpdates';
import UploadDialog from './UploadDialog.vue';
import InspectionDialog from './InspectionDialog.vue';
import UpdateSettingsDialog from './UpdateSettingsDialog.vue';
const emit = defineEmits<{ staged: []; openLibrary: [libraryId: string] }>();
const model = useUpdates(emit);
const {
  visible,
  busy,
  issue,
  active,
  batch,
  selection,
  showAll,
  page,
  manualTasks,
  sourceSearch,
  updateTab,
  updateTabs,
  visibleRows,
  showingBatch,
  scheduleTime,
  archive,
  openArchive,
  uploading,
  inspect,
  removeSource,
  deleteFailedBatch,
  labels,
  selectable,
  sourceName,
  targetName,
  stop,
  open,
  openSource,
  scopeName,
  selectAll,
  toggle,
  check,
  view,
  stage
} = model;
</script>
<template>
  <el-button plain @click="open">数据源更新</el-button>
  <el-dialog
    v-model="visible"
    class="source-update-center"
    title="数据源更新中心"
    width="min(1120px,94vw)"
    top="4vh"
    append-to-body
    @close="stop"
  >
    <el-alert v-if="issue" :title="issue" type="warning" :closable="false" />
    <div class="toolbar">
      <p>
        {{ archive ? '通过校验的下载数据自动汇入谱库。' : '检查更新后核对差异，再加入待发布。' }}
      </p>
      <span>
        <el-button v-if="archive" plain @click="openArchive">打开{{ archive.title }}</el-button>
        <el-button v-if="updateTab === 'manual'" plain :disabled="busy" @click="uploading = true">
          上传文件并查重
        </el-button>
      </span>
    </div>
    <el-tabs v-model="updateTab">
      <el-tab-pane
        v-for="tab in updateTabs"
        :key="tab.name"
        :label="tab.label"
        :name="tab.name"
        lazy
      >
        <template v-if="updateTab === tab.name">
          <div v-if="tab.name === 'auto'" class="toolbar">
            <span>每月 15 日 03:00（北京时间）起按顺序检查</span>
            <el-input
              v-model="sourceSearch"
              placeholder="搜索来源名称"
              clearable
              class="source-search"
            />
          </div>
          <el-table
            :data="visibleRows"
            row-key="key"
            empty-text="没有符合条件的来源"
            max-height="43vh"
          >
            <el-table-column label="来源／范围" min-width="250">
              <template #default="{ row: { name, task } }">
                <div>{{ name }}</div>
                <small v-if="task?.uploaded">上传文件</small>
                <small v-else-if="task && !task.needsTarget">
                  {{ scopeName(task) }} ·
                  {{
                    task.version?.startsWith('sha256:')
                      ? '文件版本 ' + task.version.slice(7, 19)
                      : task.version || '尚未检查'
                  }}
                </small>
              </template>
            </el-table-column>
            <el-table-column label="目标库" min-width="130">
              <template #default="{ row: { task } }">
                {{
                  tab.name === 'auto' && archive
                    ? archive.title
                    : task?.libraryId
                      ? targetName(task.libraryId)
                      : '—'
                }}
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="220">
              <template #default="{ row: { task } }">
                <span v-if="!task">{{ tab.name === 'auto' ? '未配置' : '需手动下载' }}</span>
                <template v-else>
                  <div v-if="task.running && task.progress">
                    <b>{{ task.progress.label }}</b>
                    <el-progress
                      :percentage="
                        task.progress.total
                          ? Math.min(
                              100,
                              Math.round((task.progress.completed * 100) / task.progress.total)
                            )
                          : 0
                      "
                      :show-text="!!task.progress.total"
                      :indeterminate="!task.progress.total"
                      :stroke-width="6"
                    />
                    <small v-if="task.progress.bytes !== undefined">
                      已下载 {{ (task.progress.bytes / 1048576).toFixed(2) }} MB
                      <template v-if="task.progress.totalBytes">
                        / {{ (task.progress.totalBytes / 1048576).toFixed(2) }} MB
                      </template>
                    </small>
                    <small v-else-if="task.progress.completed">
                      {{ task.progress.completed }}
                      <template v-if="task.progress.total">/ {{ task.progress.total }}</template>
                      {{ task.progress.unit }}
                    </small>
                    <small v-if="task.progress.filename" class="progress-file">
                      {{ task.progress.filename }}
                    </small>
                  </div>
                  <span v-else-if="task.running">任务已启动，正在等待进度…</span>
                  <span v-else-if="task.needsTarget">请选择更新范围和目标库</span>
                  <span v-else-if="!task.enabled">已停用</span>
                  <span v-else-if="task.error" class="error">{{ task.error }}</span>
                  <span v-else-if="task.archived">
                    <template v-if="task.unchanged">上游文件未变化</template>
                    <template v-else>
                      新增 {{ task.archived.addedSpectra }} 张 · 已存在
                      {{ task.archived.existingSpectra }} 张
                    </template>
                    <template v-if="task.invalid || task.archived.invalid">
                      · 跳过
                      {{ (task.invalid || 0) + (task.archived.invalid || 0) }} 条异常
                    </template>
                  </span>
                  <span v-else-if="task.batchId && task.spectra > 0">
                    <template v-if="task.unchanged">上游文件未变化 ·</template>
                    {{ task.spectra }} 张谱图 · {{ task.compounds }} 个已知结构
                    <span v-if="task.invalid">· {{ task.invalid }} 条解析异常</span>
                  </span>
                  <span v-else>{{ task.uploaded ? '已上传' : '待检查' }}</span>
                  <div v-if="task.checkedAt">
                    <small>上次成功 {{ new Date(task.checkedAt).toLocaleString() }}</small>
                  </div>
                  <div v-if="task.nextRunAt && !task.running">
                    <small>下次检查 {{ scheduleTime.format(new Date(task.nextRunAt)) }}</small>
                  </div>
                </template>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="305">
              <template #default="{ row: { source: item, task } }">
                <template v-if="task">
                  <el-button
                    v-if="task.needsTarget"
                    link
                    type="primary"
                    :disabled="busy"
                    @click="openSource(task)"
                  >
                    设置更新
                  </el-button>
                  <template v-else-if="!task.uploaded">
                    <el-button
                      link
                      type="primary"
                      :disabled="busy || task.running || !task.enabled"
                      @click="check(task)"
                    >
                      {{ task.failedBatchId ? '重试' : '检查更新' }}
                    </el-button>
                    <el-button link :disabled="busy || task.running" @click="toggle(task)">
                      {{ task.enabled ? '停用' : '启用' }}
                    </el-button>
                  </template>
                  <el-button
                    v-if="!task.managed && task.batchId && task.spectra > 0"
                    link
                    :disabled="busy"
                    @click="view(task)"
                  >
                    查看差异
                  </el-button>
                  <el-button
                    v-if="task.failedBatchId"
                    link
                    type="danger"
                    :disabled="busy || task.running"
                    @click="deleteFailedBatch(task)"
                  >
                    删除失败批次
                  </el-button>
                  <el-button
                    link
                    type="danger"
                    :disabled="busy || task.running"
                    @click="removeSource(task)"
                  >
                    移除
                  </el-button>
                </template>
                <el-button
                  v-if="tab.name === 'auto' && !task"
                  link
                  type="primary"
                  :disabled="busy"
                  @click="openSource(undefined, item)"
                >
                  配置更新
                </el-button>
                <template v-if="tab.name === 'manual' && item">
                  <el-link
                    v-if="/^https?:\/\//i.test(item.url)"
                    :href="item.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    type="primary"
                  >
                    打开官网
                  </el-link>
                  <el-button link class="manual-action" @click="uploading = true">
                    上传文件
                  </el-button>
                  <el-button
                    v-if="manualTasks.has(item.id)"
                    link
                    type="danger"
                    :disabled="busy"
                    @click="removeSource(manualTasks.get(item.id)!)"
                  >
                    移除旧任务
                  </el-button>
                </template>
              </template>
            </el-table-column>
          </el-table>
        </template>
      </el-tab-pane>
    </el-tabs>
    <template v-if="showingBatch && batch && active">
      <h4>
        {{ sourceName(active.sourceId) }} / {{ scopeName(active) }} →
        {{ targetName(active.libraryId) }}
      </h4>
      <p>
        已比对 {{ batch.spectra }} 张谱图，涉及
        {{ batch.compounds }} 个已知化合物结构；缺少结构的谱图进入待确认。
      </p>
      <div class="toolbar">
        <span>
          可新增 {{ (batch.counts.new || 0) + (batch.counts.attach || 0) }} · 补充来源
          {{ batch.counts.merge || 0 }} · 已存在 {{ batch.counts.existing || 0 }} · 上游修订
          {{ batch.counts.revision || 0 }} · 待确认 {{ batch.counts.review || 0 }} · 批次内重复
          {{ batch.counts.duplicate || 0 }} · 上游未再出现 {{ batch.counts.missing || 0 }}（谱图数）
        </span>
        <el-checkbox
          v-model="showAll"
          :disabled="busy"
          @change="
            () => {
              page = 1;
              view();
            }
          "
        >
          显示已存在
        </el-checkbox>
      </div>
      <p v-if="batch.conflicts || batch.duplicates">
        来源编号冲突 {{ batch.conflicts || 0 }} 个，内容完全重复
        {{ batch.duplicates || 0 }} 条。有冲突的记录不纳入发布。
      </p>
      <el-alert
        v-if="batch.invalid"
        :title="`${batch.invalid} 条原始记录存在异常，未计入可发布谱图。${batch.invalidExamples.map((i) => '第' + i.line + '条 ' + i.reason).join('；')}`"
        type="warning"
        :closable="false"
      />
      <div class="toolbar">
        <span>已选择 {{ selection.length }} 张（跨页保留）</span>
        <span>
          <el-button :disabled="busy" @click="selectAll">
            选择全部明确新增项（{{ (batch.counts.new || 0) + (batch.counts.attach || 0) }}）
          </el-button>
          <el-button
            :disabled="busy"
            @click="
              selection = [
                ...new Set([
                  ...selection,
                  ...batch.rows
                    .filter((r) => ['new', 'attach'].includes(r.status))
                    .map((r) => r.accession)
                ])
              ]
            "
          >
            选择本页新增项
          </el-button>
          <el-button :disabled="busy" @click="selection = []">清空选择</el-button>
        </span>
      </div>
      <el-checkbox-group v-model="selection">
        <el-table
          :data="batch.rows"
          row-key="accession"
          size="small"
          max-height="36vh"
          empty-text="没有待处理谱图"
        >
          <el-table-column label="选择" width="60">
            <template #default="{ row }">
              <el-checkbox
                :model-value="selection.includes(row.accession)"
                :disabled="!selectable(row)"
                :aria-label="'选择 ' + row.accession"
                @change="
                  (checked) => {
                    selection = checked
                      ? [...new Set([...selection, row.accession])]
                      : selection.filter((id) => id !== row.accession);
                  }
                "
              />
            </template>
          </el-table-column>
          <el-table-column label="化合物／谱图" min-width="190">
            <template #default="{ row }">
              <div>{{ row.name }}</div>
              <small>{{ row.accession }}</small>
            </template>
          </el-table-column>
          <el-table-column label="采集条件" min-width="120">
            <template #default="{ row }">
              {{ [row.level, row.adduct, row.energy].filter(Boolean).join(' · ') }}
            </template>
          </el-table-column>
          <el-table-column label="比对结果" min-width="240">
            <template #default="{ row }">
              <div>{{ labels[row.status] }}</div>
              <small>{{ row.reason }}{{ row.targetName ? ' · ' + row.targetName : '' }}</small>
            </template>
          </el-table-column>
          <el-table-column label="核对" width="80">
            <template #default="{ row }">
              <el-button link @click="inspect(row)">详情</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-checkbox-group>
      <div class="toolbar">
        <el-pagination
          v-model:current-page="page"
          :page-size="100"
          :total="batch.total"
          layout="total,prev,pager,next"
          :disabled="busy"
          @current-change="view()"
        />
        <small>每页显示 100 条；选择全部可跨页加入待发布，发布前重新核对目标库。</small>
      </div>
    </template>
    <p v-if="updateTab === 'auto'" class="hint">
      上游修订、疑似重复和已人工排除的记录不会自动覆盖。停用来源不会删除已发布数据。
    </p>
    <template #footer>
      <el-button :disabled="busy" @click="visible = false">关闭</el-button>
      <el-button
        v-if="showingBatch"
        type="primary"
        :disabled="busy || !selection.length"
        :loading="busy"
        @click="stage"
      >
        加入待发布（{{ selection.length }} 张谱图）
      </el-button>
    </template>
  </el-dialog>
  <UploadDialog :model="model" />
  <InspectionDialog :model="model" />
  <UpdateSettingsDialog :model="model" />
</template>
<style scoped src="./sources.css"></style>
