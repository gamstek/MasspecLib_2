<script setup lang="ts">
import type { ViewModel } from './useDelivery';

const props = defineProps<{
  model: Pick<
    ViewModel,
    | 'busy'
    | 'schema'
    | 'libraries'
    | 'wizard'
    | 'step'
    | 'draft'
    | 'categoryKey'
    | 'libraryId'
    | 'keyword'
    | 'candidatePage'
    | 'candidates'
    | 'compoundIds'
    | 'allMatching'
    | 'displayName'
    | 'deliveryGroups'
    | 'deliveryGroupId'
    | 'groupBusy'
    | 'groupIssue'
    | 'fieldGroup'
    | 'fieldSearch'
    | 'selectedOnly'
    | 'loginAccount'
    | 'loginAccountIssue'
    | 'candidateBusy'
    | 'candidateIssue'
    | 'candidateReady'
    | 'selectedCandidateCount'
    | 'candidateSelection'
    | 'scopeNeedsUpdate'
    | 'customerSuggestions'
    | 'customerHint'
    | 'candidateCategories'
    | 'createAccessAccount'
    | 'visibleFieldOptions'
    | 'chooseVisibleFields'
    | 'featureGroups'
    | 'canCheckData'
    | 'toggleAllMatching'
    | 'selectLibrary'
    | 'searchCandidates'
    | 'toggleCompound'
    | 'editSelection'
    | 'addSelection'
    | 'addGroupSelection'
    | 'groupVisible'
    | 'wizardIssues'
    | 'groupNames'
    | 'fieldCount'
    | 'saveDraft'
    | 'leaveWizard'
    | 'build'
  >;
}>();
const {
  busy,
  schema,
  libraries,
  wizard,
  step,
  draft,
  categoryKey,
  libraryId,
  keyword,
  candidatePage,
  candidates,
  compoundIds,
  allMatching,
  displayName,
  deliveryGroups,
  deliveryGroupId,
  groupBusy,
  groupIssue,
  fieldGroup,
  fieldSearch,
  selectedOnly,
  loginAccount,
  loginAccountIssue,
  candidateBusy,
  candidateIssue,
  candidateReady,
  selectedCandidateCount,
  candidateSelection,
  scopeNeedsUpdate,
  customerSuggestions,
  customerHint,
  candidateCategories,
  createAccessAccount,
  visibleFieldOptions,
  chooseVisibleFields,
  featureGroups,
  canCheckData,
  toggleAllMatching,
  selectLibrary,
  searchCandidates,
  toggleCompound,
  editSelection,
  addSelection,
  addGroupSelection,
  groupVisible,
  wizardIssues,
  groupNames,
  fieldCount,
  saveDraft,
  leaveWizard,
  build
} = props.model;
</script>
<template>
  <el-dialog
    v-model="wizard"
    :before-close="leaveWizard"
    class="delivery-wizard"
    :title="draft.replacesId ? '重新配置交付' : '创建客户交付'"
    width="1050px"
    :close-on-click-modal="false"
  >
    <el-steps :active="step" finish-status="success">
      <el-step title="名称及时间" />
      <el-step title="数据范围" />
      <el-step title="显示方式及功能" />
      <el-step title="交付字段" />
      <el-step title="客户账号" />
      <el-step title="核对生成" />
    </el-steps>
    <el-form v-if="step === 0" label-width="140px" class="wizard-step">
      <el-alert
        v-if="draft.replacesId"
        title="保存后更新此交付的配置与预览，并保留历史快照；核对预览后需重新生成安装包。"
        type="info"
        :closable="false"
      />
      <el-form-item label="客户名称">
        <div class="customer-name-field">
          <el-autocomplete
            v-model="draft.customerName"
            :fetch-suggestions="customerSuggestions"
            :trigger-on-focus="false"
            :maxlength="120"
            :disabled="!!draft.replacesId"
            clearable
            placeholder="填写客户名称"
            @input="
              () => {
                draft.tenantId = '';
                draft.access.userId = '';
                draft.access.offlineCredentialId = '';
              }
            "
            @select="
              (item: any) => {
                draft.tenantId = item.tenantId;
                draft.access.userId = '';
                draft.access.offlineCredentialId = '';
              }
            "
          >
            <template #default="{ item }">
              <span>{{ item.value }}</span>
              <small>{{ item.detail }}</small>
            </template>
          </el-autocomplete>
          <span class="customer-hint">{{ customerHint }}</span>
        </div>
      </el-form-item>
      <el-form-item label="交付时间">
        <el-date-picker
          v-model="draft.deliveryAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
          :clearable="false"
        />
      </el-form-item>
      <el-form-item label="授权到期时间">
        <el-date-picker
          v-model="draft.expiresAt"
          type="datetime"
          placeholder="留空表示长期"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
        />
      </el-form-item>
      <el-form-item label="备注">
        <el-input v-model="draft.notes" type="textarea" :maxlength="2000" show-word-limit />
      </el-form-item>
    </el-form>
    <div v-if="step === 1" class="wizard-step">
      <div class="filter-line">
        <el-select
          v-model="deliveryGroupId"
          placeholder="选择自建分组"
          clearable
          filterable
          :disabled="groupBusy"
        >
          <el-option
            v-for="group in deliveryGroups"
            :key="group.id"
            :label="`${group.class_name}（${group.count} 条）`"
            :value="group.id"
            :disabled="!group.count"
          />
        </el-select>
        <el-button
          :loading="groupBusy"
          :disabled="!deliveryGroupId || scopeNeedsUpdate"
          @click="addGroupSelection"
        >
          整组加入
        </el-button>
      </div>
      <p v-if="groupIssue" role="alert">{{ groupIssue }}</p>
      <div class="filter-line">
        <el-select v-model="libraryId" placeholder="选择原始数据库" @change="selectLibrary">
          <el-option v-for="l in libraries" :key="l.id" :label="l.title" :value="l.id" />
        </el-select>
        <el-input
          v-model="keyword"
          placeholder="按名称、CAS或分子式筛选"
          @keyup.enter="
            () => {
              candidatePage = 1;
              searchCandidates();
            }
          "
        />
        <el-tree-select
          v-model="categoryKey"
          :data="candidateCategories"
          node-key="key"
          :props="{ label: 'label', children: 'children', value: 'key' }"
          check-strictly
          clearable
          filterable
          placeholder="规范分类筛选"
        />
        <el-button
          @click="
            () => {
              candidatePage = 1;
              searchCandidates();
            }
          "
        >
          查询
        </el-button>
      </div>
      <p v-if="candidateIssue" role="alert">{{ candidateIssue }}</p>
      <p v-else-if="libraryId && !candidateReady && !candidateBusy">
        请先查询并核对当前条件，才能加入交付范围。
      </p>
      <el-table v-loading="candidateBusy" :data="candidates.rows" height="270">
        <el-table-column width="55">
          <template #default="{ row }">
            <el-checkbox
              :disabled="!candidateReady || allMatching"
              :model-value="allMatching || compoundIds.includes(Number(row.id))"
              :aria-label="`选择 ${row.main_name}`"
              @change="(value) => toggleCompound(row.id, value)"
            />
          </template>
        </el-table-column>
        <el-table-column prop="main_name" label="名称" />
        <el-table-column prop="cas" label="CAS" />
        <el-table-column prop="formula" label="分子式" />
      </el-table>
      <el-pagination
        v-model:current-page="candidatePage"
        :disabled="!candidateReady"
        :total="candidates.total"
        :page-size="50"
        layout="total, prev, pager, next"
        @current-change="searchCandidates"
      />
      <div class="filter-line">
        <el-button
          :disabled="!allMatching && (!candidateReady || !candidates.total)"
          :type="allMatching ? 'primary' : 'default'"
          :aria-pressed="allMatching"
          @click="toggleAllMatching"
        >
          {{ allMatching ? '取消全选' : '全选筛选结果' }}
        </el-button>
        <span v-if="candidateReady" role="status">
          {{
            allMatching
              ? `已全选 ${selectedCandidateCount} 条（含其他页）`
              : `已选择 ${selectedCandidateCount} 条`
          }}
        </span>
        <el-input v-model="displayName" placeholder="客户看到的数据来源名称" :maxlength="120" />
        <el-button :disabled="!candidateSelection" @click="addSelection">
          加入／更新交付范围
        </el-button>
      </div>
      <el-table :data="draft.selections" empty-text="尚未加入交付范围">
        <el-table-column prop="displayName" label="交付来源名称" />
        <el-table-column label="条件">
          <template #default="s">
            {{
              s.row.onlySelected
                ? `勾选 ${s.row.compoundIds.length} 条`
                : s.row.estimatedCount == null
                  ? '全部匹配记录'
                  : `全部匹配 · ${s.row.estimatedCount} 条`
            }}；{{ s.row.keyword || '不限文字' }}；{{
              s.row.categoryKey
                ? '已选分类'
                : s.row.classIds?.length
                  ? `${s.row.classIds.length} 个分类条件`
                  : '不限分类'
            }}
          </template>
        </el-table-column>
        <el-table-column width="140">
          <template #default="s">
            <el-button link type="primary" @click="editSelection(s.row)">编辑</el-button>
            <el-button link type="danger" @click="draft.selections.splice(s.$index, 1)">
              移除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <div v-if="step === 2" class="wizard-step">
      <el-form label-position="top">
        <el-form-item label="客户端显示方式">
          <el-radio-group v-model="draft.policy.presentation.mode">
            <el-radio value="standard">列表＋详情</el-radio>
            <el-radio value="table" :disabled="schema.presentationVersion !== 1">
              单页表格（自选字段）
            </el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <p>下一步选择字段；表格模式仅显示已选字段，默认无详情入口。</p>
      <section v-for="group in featureGroups" :key="group.name" class="feature-group">
        <h3>{{ group.name }}</h3>
        <el-checkbox
          v-for="key in group.keys.filter((k) => schema.featureLabels[k])"
          :key="key"
          v-model="draft.policy.features[key]"
        >
          {{ schema.featureLabels[key] }}
        </el-checkbox>
        <template v-if="group.keys.includes('export') && canCheckData">
          <el-checkbox v-if="schema.featureLabels.checks" v-model="draft.policy.features.checks">
            {{ schema.featureLabels.checks }}
          </el-checkbox>
          <el-checkbox
            v-if="draft.policy.features.checks && schema.featureLabels.review"
            v-model="draft.policy.features.review"
          >
            {{ schema.featureLabels.review }}
          </el-checkbox>
        </template>
      </section>
      <el-form v-if="draft.policy.features.classification" label-position="top">
        <el-form-item label="分类导航层级">
          <el-select
            v-model="draft.policy.classification.navigationDepth"
            @change="(v) => (draft.policy.features.classificationSubdivide = v === 2)"
          >
            <el-option :value="1" label="一级：固定大类" />
            <el-option :value="2" label="两级：固定大类 → 统一细类" />
          </el-select>
          <p>三级及更细原分类保留为详情标签，不生成更多导航层级。</p>
        </el-form-item>
      </el-form>
      <el-form
        v-if="draft.policy.fields.classification?.includes('source_labels')"
        label-position="top"
      >
        <el-form-item label="原始分类标签保留深度">
          <el-select v-model="draft.policy.classification.tagDepth">
            <el-option :value="0" label="保留全部层级" />
            <el-option
              v-for="depth in 10"
              :key="depth"
              :value="depth"
              :label="`保留原始分类前 ${depth} 级`"
            />
          </el-select>
          <p>
            此项控制原始标签交付范围，不增加左侧导航层级。保留全部时可在详情查看完整原始分类；单页表格可选择原始分类标签列。
          </p>
        </el-form-item>
      </el-form>
      <el-alert
        title="所选数据随安装包交付。彻底删除默认关闭；内置数据操作只影响客户本机工作区。个人数据导入可配置；客户自有数据始终可以备份和导出。选择离子源参数原文将交付整段原文，请在预览中核对。"
        type="info"
        :closable="false"
      />
    </div>
    <div v-if="step === 3" class="wizard-step">
      <p>
        选择客户可以看到的字段。字段按功能分组，至少保留一个质谱或谱图字段，以及一个液相方法字段。
      </p>
      <div class="field-workspace">
        <el-menu :default-active="fieldGroup" @select="(key) => (fieldGroup = key)">
          <el-menu-item
            v-for="group in Object.keys(schema.fields).filter(groupVisible)"
            :key="group"
            :index="group"
          >
            {{ groupNames[group] }}
            <small>{{ fieldCount(group) }}</small>
          </el-menu-item>
        </el-menu>
        <div class="field-panel">
          <div class="filter-line">
            <el-input v-model="fieldSearch" clearable placeholder="查找字段" />
            <el-checkbox v-model="selectedOnly">只显示已选</el-checkbox>
            <el-button @click="chooseVisibleFields(true)">全选当前字段</el-button>
            <el-button @click="chooseVisibleFields(false)">清空当前字段</el-button>
          </div>
          <div class="field-options">
            <el-checkbox
              v-for="[key, label] in visibleFieldOptions"
              :key="key"
              :model-value="draft.policy.fields[fieldGroup]?.includes(key)"
              :disabled="fieldGroup === 'compound' && key === 'main_name'"
              @change="
                (checked) => {
                  const selected = new Set(draft.policy.fields[fieldGroup] || []);
                  if (checked) selected.add(key);
                  else if (!(fieldGroup === 'compound' && key === 'main_name'))
                    selected.delete(key);
                  draft.policy.fields[fieldGroup] = [...selected];
                }
              "
            >
              {{ label }}
            </el-checkbox>
          </div>
        </div>
      </div>
    </div>
    <div v-if="step === 4" class="wizard-step access-account">
      <h3>客户登录账号</h3>
      <p>所选数据将内置到客户 MSI。客户安装后输入此账号和密码即可使用，无需连接服务器。</p>
      <el-alert
        v-if="draft.access.offlineCredentialId"
        :title="`已设置客户账号${draft.offlineUsername ? '：' + draft.offlineUsername : ''}；不重新设置则沿用原账号密码。`"
        type="success"
        :closable="false"
      />
      <el-divider content-position="left">
        {{ draft.access.offlineCredentialId ? '重新设置账号密码（可选）' : '设置账号密码' }}
      </el-divider>
      <p>账号3–80位，以英文字母或数字开头，可使用_.@-；密码8–20位，区分大小写，两次输入须一致。</p>
      <el-alert v-if="loginAccountIssue" :title="loginAccountIssue" type="info" :closable="false" />
      <el-form label-width="100px">
        <el-form-item label="账号">
          <el-input
            v-model="loginAccount.username"
            autocomplete="off"
            placeholder="至少3位，字母数字及_.@-"
          />
        </el-form-item>
        <el-form-item label="密码">
          <el-input
            v-model="loginAccount.password"
            type="password"
            show-password
            autocomplete="new-password"
            placeholder="8–20位"
            maxlength="20"
          />
        </el-form-item>
        <el-form-item label="确认密码">
          <el-input
            v-model="loginAccount.passwordConfirm"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>
        <el-form-item>
          <el-button :loading="busy" :disabled="!!loginAccountIssue" @click="createAccessAccount">
            保存客户账号密码
          </el-button>
        </el-form-item>
      </el-form>
      <el-alert
        title="重新设置只用于接下来生成的交付和安装包，已发送安装包的账号密码保持原样。"
        type="info"
        :closable="false"
      />
    </div>
    <div v-if="step === 5" class="wizard-step">
      <div class="filter-line">
        <el-button @click="step = 1">修改数据范围</el-button>
        <el-button @click="step = 2">修改功能</el-button>
        <el-button @click="step = 3">修改字段</el-button>
        <el-button @click="step = 4">修改账号</el-button>
      </div>
      <h3>{{ draft.customerName }}</h3>
      <p>
        交付时间：{{ new Date(draft.deliveryAt).toLocaleString() }}；授权期限：{{
          draft.expiresAt ? new Date(draft.expiresAt).toLocaleString() : '长期'
        }}
      </p>
      <p>客户登录：{{ draft.offlineUsername }}；所选数据内置安装包</p>
      <p v-if="draft.notes">备注：{{ draft.notes }}</p>
      <p v-for="selected in draft.selections" :key="selected.libraryId">
        数据库：{{ selected.displayName }} ·
        {{
          selected.onlySelected ? `勾选 ${selected.compoundIds.length} 条` : '符合当前筛选的记录'
        }}
      </p>
      <p>
        开放功能：{{
          Object.keys(draft.policy.features)
            .filter((k) => draft.policy.features[k])
            .map((k) => schema.featureLabels[k])
            .join('、') || '基本信息查询'
        }}
      </p>
      <p v-for="group in Object.keys(schema.fields).filter(groupVisible)" :key="group">
        {{ groupNames[group] }}：{{
          (draft.policy.fields[group] || [])
            .map((k: string) => schema.fields[group][k])
            .join('、') || '不交付'
        }}
      </p>
      <el-alert
        title="保存修改覆盖当前配置，自动更新预览前100条；核对后发布版本，已发安装包保持不变。"
        type="info"
        :closable="false"
      />
    </div>
    <template #footer>
      <ul v-if="wizardIssues.length" class="wizard-issues" aria-live="polite">
        <li v-for="issue in wizardIssues" :key="issue">{{ issue }}</li>
      </ul>
      <el-button :disabled="busy" @click="leaveWizard()">关闭</el-button>
      <el-button :disabled="busy" @click="saveDraft">保存草稿</el-button>
      <el-button v-if="step > 0" :disabled="busy" @click="step--">上一步</el-button>
      <el-button
        v-if="step < 5"
        type="primary"
        :disabled="busy || !!wizardIssues.length"
        @click="step++"
      >
        下一步
      </el-button>
      <el-button
        v-else
        type="primary"
        :loading="busy"
        :disabled="!!wizardIssues.length"
        @click="build"
      >
        保存配置并预览
      </el-button>
    </template>
  </el-dialog>
</template>
<style scoped src="./delivery.css"></style>
