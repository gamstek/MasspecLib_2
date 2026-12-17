<script setup lang="ts">
defineOptions({ name: 'WorkspacePage' });
import { Refresh, Plus, FolderOpened, Check } from '@element-plus/icons-vue';
import { sourceDraft } from '../sources/draft';
import { useLibrary } from './useLibrary';
import CompoundTable from './CompoundTable.vue';
import MassBankUpdate from '../sources/MassBankUpdate.vue';
import LibrarySearch from './LibrarySearch.vue';
import { majorKey } from '@masspec/shared/fixedMajors.mjs';
import LibraryEditor from './LibraryEditor.vue';
import PageHeader from '../../components/PageHeader.vue';
import StatePanel from '../../components/StatePanel.vue';
import ListPager from '../../components/ListPager.vue';
const {
  libraries,
  library,
  result,
  detail,
  term,
  query,
  trash,
  busy,
  error,
  notice,
  filters,
  groups,
  groupName,
  mode,
  pending,
  selected,
  category,
  writable,
  target,
  run,
  reload,
  select,
  search,
  addGroup,
  across,
  acrossResult,
  showMatches,
  edit,
  stage,
  batch,
  close,
  backup,
  restore,
  publish,
  publishSource
} = useLibrary();
</script>
<template>
  <section v-loading="busy" aria-label="谱库工作台">
    <StatePanel v-if="error" kind="error" :message="error" />
    <StatePanel v-if="notice" kind="success" :message="notice" />
    <div v-if="sourceDraft" class="panel">
      <h2>待发布数据源更新</h2>
      <p>
        批次 {{ sourceDraft.body.batchId }} · 已选择 {{ sourceDraft.body.selected.length }} 张谱图
      </p>
      <div class="toolbar">
        <button class="control primary" :disabled="busy" @click="run(publishSource)">
          确认发布
        </button>
        <button class="control" :disabled="busy" @click="sourceDraft = null">放弃变更</button>
      </div>
    </div>
    <div v-else-if="pending" class="panel">
      <h2>待发布变更 · {{ mode }}</h2>
      <p>目标库：{{ target }}</p>
      <p v-if="pending.body.record">
        化合物：{{ pending.body.record.compound.main_name }} ·
        {{ pending.body.record.compound.cas }}
      </p>
      <p v-else-if="pending.body.backup">
        将使用 {{ pending.body.backup.createdAt }} 的备份覆盖工作区（{{
          pending.body.backup.changes.length
        }}
        条变更）。
      </p>
      <p v-else>影响 {{ pending.body.records?.length || pending.body.ids?.length }} 条记录</p>
      <p v-if="pending.body.records">
        预览：{{
          pending.body.records
            .slice(0, 5)
            .map((r) => r.compound.main_name)
            .join('、')
        }}
      </p>
      <div class="toolbar">
        <button class="control primary" :disabled="busy" @click="run(publish)">确认发布</button>
        <button class="control" :disabled="busy" @click="close">放弃变更</button>
      </div>
    </div>
    <LibraryEditor
      v-else-if="mode"
      :mode="mode"
      :title="library?.title"
      :record="detail?.record"
      @cancel="close"
      @stage="stage"
    />
    <template v-else>
      <PageHeader title="谱库工作台" :description="`已登记 ${libraries.length} 个谱库`">
        <button class="control" @click="run(() => reload(library?.libraryId))">
          <Refresh />
          刷新
        </button>
        <MassBankUpdate @open-library="(id) => run(() => reload(id))" />
        <button class="control primary" @click="mode = '导入新库'">
          <Plus />
          导入新库
        </button>
      </PageHeader>
      <div class="catalog">
        <button
          class="control"
          v-for="l in libraries"
          :key="l.libraryId"
          :disabled="l.status !== 'ready'"
          :aria-pressed="l === library"
          @click="run(() => select(l))"
        >
          <span class="library-title">
            <FolderOpened aria-hidden="true" />
            {{ l.title }}
            <Check v-if="l === library" aria-hidden="true" />
          </span>
          <small>
            {{
              l.issue ||
              `${Number(l.total).toLocaleString()} 条 · ${l.readOnly ? '只读' : '可编辑'}`
            }}
          </small>
        </button>
      </div>
      <StatePanel
        v-if="!library && !busy && !error"
        kind="empty"
        message="暂无可用谱库。选择“导入新库”并下载 Excel 模板，即可创建管理库。"
      />
      <div class="panel" v-if="library">
        <LibrarySearch
          v-model:term="term"
          v-model:filters="filters"
          :categories="result?.categories"
          :advanced="library.adapter === 'lds-cn'"
          :busy="busy"
          @submit="run(() => search())"
          @across="run(across)"
        />
        <div v-if="acrossResult" class="toolbar panel">
          <span>「{{ acrossResult.keyword }}」各库命中数</span>
          <button
            v-for="m in acrossResult.matches"
            :key="m.item.libraryId"
            class="control"
            :disabled="!m.total"
            @click="run(() => showMatches(m.item))"
          >
            {{ m.item.title }} · {{ m.total }}
          </button>
          <button class="control" @click="acrossResult = null">收起</button>
        </div>
        <form
          v-if="!trash && selected.length"
          action="/admin/groups"
          method="post"
          class="toolbar panel"
          @submit.prevent="run(addGroup)"
        >
          <label for="group-name">分组名称</label>
          <input
            id="group-name"
            name="name"
            list="groups"
            required
            maxlength="80"
            v-model.trim="groupName"
          />
          <datalist id="groups">
            <option v-for="g in groups" :key="g.id" :value="g.class_name" />
          </datalist>
          <button class="control" type="submit" :disabled="busy">加入分组</button>
        </form>
        <div v-if="writable" class="toolbar actions">
          <button type="button" class="control" @click="run(() => select(library, !trash))">
            {{ trash ? '返回在库记录' : `回收站 (${library.trashed || 0})` }}
          </button>
          <button
            v-if="trash"
            class="control"
            :disabled="!selected.length"
            @click="batch('restore', '恢复记录')"
          >
            恢复所选
          </button>
          <template v-else>
            <button class="control" @click="mode = '新增化合物'">新增化合物</button>
            <button class="control" @click="mode = '批量导入'">批量导入</button>
            <button class="control" @click="run(backup)">下载备份</button>
            <details>
              <summary>恢复备份</summary>
              <label for="restore">工作区 JSON</label>
              <input
                id="restore"
                type="file"
                accept=".json"
                @change="(e) => run(() => restore((e.target as HTMLInputElement).files?.[0]))"
              />
            </details>
            <button
              class="control"
              :disabled="!selected.length"
              @click="batch('delete', '移入回收站')"
            >
              移入回收站
            </button>
            <template v-if="selected.length">
              <label for="category">分类</label>
              <select id="category" name="category" v-model="category">
                <option value="">请选择</option>
                <option
                  v-for="c in result?.categories"
                  :key="c.category_code"
                  :value="majorKey(c.category_code)"
                >
                  {{ c.category_name }}
                </option>
              </select>
              <button class="control" :disabled="!category" @click="batch('assign', '更改分类')">
                更改分类
              </button>
            </template>
          </template>
        </div>
        <template v-if="result">
          <CompoundTable
            :result="result"
            :writable="writable"
            :trash="trash"
            v-model="selected"
            :library-id="library.libraryId"
            @edit="(id) => run(() => edit(id))"
          />
          <ListPager
            :page="result.page"
            :total="result.total"
            :busy="busy"
            @change="(page) => run(() => search(page, query))"
          />
        </template>
      </div>
    </template>
  </section>
</template>
<style scoped>
.library-title {
  display: flex;
  align-items: start;
  gap: 8px;
  line-height: 20px;
}
.library-title svg,
.toolbar > .control svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.library-title svg {
  margin-top: 2px;
  color: var(--muted);
}
.library-title svg:nth-child(2) {
  margin-left: auto;
  color: var(--accent);
}
.catalog small {
  padding-left: 24px;
  font-weight: 400;
}
.catalog .control {
  justify-items: stretch;
}
.catalog .control[aria-pressed='true'] svg {
  color: var(--accent);
}
.actions .control {
  border-color: transparent;
  background: var(--canvas);
}
.actions .control:enabled:hover {
  color: var(--accent);
  background: var(--selected);
}
</style>
