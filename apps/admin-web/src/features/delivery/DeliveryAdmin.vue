<script setup lang="ts">
import { useDelivery } from './useDelivery';
import PageHeader from '../../components/PageHeader.vue';
import StatePanel from '../../components/StatePanel.vue';
import { Plus } from '@element-plus/icons-vue';
import DeliveryWizard from './DeliveryWizard.vue';
import ConfigurationDialog from './ConfigurationDialog.vue';
import PreviewDialog from './PreviewDialog.vue';
import CredentialDialog from './CredentialDialog.vue';
import { displayTime } from './release';

const model = useDelivery();
const {
  releaseStates,
  tab,
  busy,
  schema,
  state,
  tenantName,
  credentials,
  releaseQuery,
  releaseCustomer,
  releaseStatus,
  deletedReleases,
  filteredReleases,
  releaseStats,
  selectStat,
  viewConfiguration,
  startWizard,
  actionLabels,
  deleteDraft,
  resumeDraft,
  openPreview,
  generateInstaller,
  installerId,
  installerProgress,
  revoke,
  manageRelease
} = model;
</script>
<template>
  <div class="admin-workspace">
    <CredentialDialog ref="credentials" />
    <PageHeader title="客户交付" description="选择数据、配置字段和客户账号，预览后发布交付版本">
      <el-button
        type="primary"
        :disabled="busy || !schema.fields.compound?.main_name"
        @click="startWizard()"
      >
        <Plus width="16"/> 创建客户交付
      </el-button>
    </PageHeader>
    <StatePanel v-if="model.error.value" kind="error" :message="model.error.value"/>
    <div v-if="installerId" class="installer-status" role="status">
      <span>{{ installerProgress == null ? '正在生成客户 MSI…' : `正在下载客户 MSI ${installerProgress}%` }}</span>
      <progress aria-label="客户 MSI 下载进度" :value="installerProgress" max="100" />
    </div>
    <div class="release-stats">
      <button
        v-for="item in releaseStats"
        :key="item.label"
        class="stat-card"
        :aria-pressed="item.state==='deleted'?tab==='trash':tab==='releases' && releaseStatus===item.state"
        :class="{
          selected:
            item.state === 'deleted'
              ? tab === 'trash'
              : tab === 'releases' && releaseStatus === item.state
        }"
        @click="selectStat(item.state)"
      >
        <span>{{ item.label }}</span>
        <strong>{{ item.value }}</strong>
        <small>{{ item.state === 'deleted' ? '可恢复为草稿' : '查看版本 →' }}</small>
      </button>
    </div>
    <section v-if="state.drafts?.length" class="saved-drafts">
      <h3>未完成的配置草稿</h3>
      <el-table :data="state.drafts" row-key="id" max-height="180">
        <el-table-column label="客户名称">
          <template #default="{ row }">{{ row.customerName?.trim() || '未命名客户' }}</template>
        </el-table-column>
        <el-table-column label="保存时间">
          <template #default="{ row }">{{ new Date(row.updatedAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="185">
          <template #default="{ row }">
            <el-button link type="primary" :disabled="busy" @click="resumeDraft(row)">
              继续配置
            </el-button>
            <el-button link type="danger" :disabled="busy" @click="deleteDraft(row)">
              删除草稿
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>
    <el-tabs v-model="tab" class="management-tabs">
      <el-tab-pane label="交付记录" name="releases">
        <div class="version-filters">
          <el-input v-model="releaseQuery" clearable placeholder="搜索客户名称、交付日期或数据库" />
          <el-select v-model="releaseCustomer" clearable placeholder="全部客户">
            <el-option v-for="t in state.tenants" :key="t.id" :label="t.name" :value="t.id" />
          </el-select>
          <el-select v-model="releaseStatus" clearable placeholder="全部状态">
            <el-option
              v-for="key in ['draft', 'published', 'revoked', 'superseded']"
              :key="key"
              :value="key"
              :label="releaseStates[key]"
            />
          </el-select>
          <el-button
            @click="
              () => {
                releaseQuery = '';
                releaseCustomer = '';
                releaseStatus = '';
              }
            "
          >
            重置
          </el-button>
          <span>{{ filteredReleases.length }} 条交付记录</span>
        </div>
        <el-table :data="filteredReleases" empty-text="尚未创建客户交付">
          <el-table-column label="客户名称" min-width="200" show-overflow-tooltip>
            <template #default="s">
              {{ tenantName(s.row.tenantId) }}
              <small v-if="s.row.title !== tenantName(s.row.tenantId)" class="legacy-title">
                {{ s.row.title }}
              </small>
            </template>
          </el-table-column>
          <el-table-column label="交付时间" width="170">
            <template #default="s">{{ displayTime(s.row) }}</template>
          </el-table-column>
          <el-table-column label="交付数据库" min-width="220">
            <template #default="s">
              <div v-for="(db, i) in s.row.sources || []" :key="db.sourceKey || i">
                {{ db.displayName }}（{{ db.count }}）
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="total" label="化合物" width="84" align="right" />
          <el-table-column label="状态" width="130">
            <template #default="s">
              <el-tag
                :type="
                  s.row.state === 'published'
                    ? 'success'
                    : s.row.state === 'draft'
                      ? 'warning'
                      : 'info'
                "
                effect="light"
              >
                {{ releaseStates[s.row.state] || s.row.state }}
              </el-tag>
              <small v-if="s.row.packageInfo">· 已生成安装包</small>
            </template>
          </el-table-column>
          <el-table-column label="有效期" width="100">
            <template #default="s">
              {{ s.row.expiresAt ? new Date(s.row.expiresAt).toLocaleDateString() : '长期' }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="264" fixed="right">
            <template #default="s">
              <el-button
                link
                :type="s.row.state === 'draft' ? 'primary' : 'default'"
                @click="openPreview(s.row)"
              >
                客户预览
              </el-button>
              <el-button
                v-if="['draft', 'published'].includes(s.row.state) && s.row.access?.mode === 'offline'"
                link
                type="primary"
                :disabled="busy"
                :loading="installerId === s.row.id"
                @click="generateInstaller(s.row)"
              >
                生成客户MSI
              </el-button>
              <el-dropdown
                trigger="click"
                :disabled="busy"
                @command="
                  (action: string) =>
                    action === 'credentials'
                      ? credentials?.open(s.row)
                      : action === 'view'
                        ? viewConfiguration(s.row)
                        : action === 'new'
                          ? startWizard(s.row)
                          : action === 'revoke'
                            ? revoke(s.row)
                            : manageRelease(s.row, 'delete')
                "
              >
                <el-button link :disabled="busy">更多操作</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="view">查看配置</el-dropdown-item>
                    <el-dropdown-item command="credentials">查看登录凭据</el-dropdown-item>
                    <el-dropdown-item command="new">编辑配置</el-dropdown-item>
                    <el-dropdown-item
                      v-if="s.row.access?.mode !== 'offline' && s.row.state !== 'revoked'"
                      command="revoke"
                    >
                      撤销在线授权
                    </el-dropdown-item>
                    <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane :label="`回收站（${deletedReleases.length}）`" name="trash">
        <el-alert
          title="删除后进入回收站，已有客户安装包仍可使用。恢复后为草稿，可重新预览生成；彻底删除仅清除此交付快照及复核记录，源数据库和操作记录保留。"
          type="info"
          :closable="false"
        />
        <el-table :data="deletedReleases" empty-text="回收站为空">
          <el-table-column label="客户">
            <template #default="s">{{ tenantName(s.row.tenantId) }}</template>
          </el-table-column>
          <el-table-column prop="title" label="交付名称" min-width="210" show-overflow-tooltip />
          <el-table-column prop="version" label="版本" />
          <el-table-column prop="total" label="化合物" width="84" align="right" />
          <el-table-column label="删除时间">
            <template #default="s">{{ new Date(s.row.deletedAt).toLocaleString() }}</template>
          </el-table-column>
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="s">
              <el-button link @click="viewConfiguration(s.row)">查看配置</el-button>
              <el-button
                link
                type="primary"
                :disabled="busy"
                @click="manageRelease(s.row, 'restore')"
              >
                恢复为草稿
              </el-button>
              <el-button link type="danger" :disabled="busy" @click="manageRelease(s.row, 'purge')">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane label="操作记录" name="events">
        <el-table :data="state.events">
          <el-table-column prop="at" label="时间" width="220" />
          <el-table-column label="操作" width="180">
            <template #default="s">{{ actionLabels[s.row.action] || s.row.action }}</template>
          </el-table-column>
          <el-table-column label="操作者">
            <template #default="s">
              {{ state.users.find((u: any) => u.id === s.row.actor)?.username || s.row.actor }}
            </template>
          </el-table-column>
          <el-table-column label="对象">
            <template #default="s">
              {{ typeof s.row.target === 'object' ? JSON.stringify(s.row.target) : s.row.target }}
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
    <DeliveryWizard :model="model" />
    <ConfigurationDialog :model="model" />
    <PreviewDialog :model="model" />
  </div>
</template>
<style scoped src="./delivery.css"></style>
