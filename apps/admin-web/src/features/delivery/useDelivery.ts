import CredentialDialog from './CredentialDialog.vue';

import { onBeforeRouteLeave } from 'vue-router';

import { useReleaseFilter } from './useReleaseFilter';

import { call as request, downloadInstaller } from '../../api/http';
import type { DeliveryState } from '../../api/contracts';

import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';

import { ElMessage, ElMessageBox } from 'element-plus';

import {
  classificationCatalog,
  classificationKey,
  classificationAxes
} from '@masspec/shared/deliveryClassification.mjs';

import { compoundColumns } from '@masspec/shared/deliveryPresentation.mjs';

import { addDeliveryGroup } from '@masspec/shared/deliveryGroupSelection.ts';

export function useDelivery() {
  const clone = (value: any): any => JSON.parse(JSON.stringify(value));

  const releaseStates: Record<string, string> = {
    draft: '待生成安装包',
    published: '已冻结内容',
    revoked: '已撤销',
    superseded: '已有新版本',
    deleted: '回收站'
  };

  const tab = ref('releases'),
    busy = ref(false),
    error = ref(''),
    schema = ref<any>({ fields: {}, featureLabels: {} }),
    state = ref<any>({ users: [], tenants: [], releases: [], jobs: [], events: [] }),
    libraries = ref<any[]>([]);

  const wizard = ref(false),
    step = ref(0),
    draft = reactive<any>({
      title: '',
      version: '',
      tenantId: '',
      customerName: '',
      expiresAt: '',
      selections: [],
      policy: { fields: {}, features: {} }
    });

  const wizardInitial = ref('');

  const draftId = ref(''),
    draftRevision = ref(0),
    autoPreviewJob = ref(''),
    categoryKey = ref('');

  const libraryId = ref(''),
    keyword = ref(''),
    classIds = ref<number[]>([]),
    candidatePage = ref(1),
    candidates = ref<any>({ rows: [], total: 0, classes: [] }),
    compoundIds = ref<number[]>([]),
    allMatching = ref(false),
    displayName = ref('');

  const deliveryGroups = ref<{ id: number; class_name: string; count: number }[]>([]);

  const deliveryGroupId = ref<number>();

  const groupBusy = ref(false);

  const groupIssue = ref('');

  const configView = ref<any>(),
    fieldGroup = ref('compound'),
    fieldSearch = ref(''),
    selectedOnly = ref(false);

  const loginAccount = reactive({ username: '', password: '', passwordConfirm: '' });

  const loginAccountIssue = computed(() =>
    !/^[a-zA-Z0-9][a-zA-Z0-9_.@-]{2,79}$/.test(loginAccount.username.trim())
      ? '账号须为3–80位英文字母、数字或_.@-，首位为字母或数字'
      : loginAccount.password.length < 8 || loginAccount.password.length > 20
        ? '密码须为8–20位'
        : loginAccount.password !== loginAccount.passwordConfirm
          ? '两次输入的密码不一致'
          : ''
  );

  const preview = ref<any>(),
    previewRows = ref<any[]>([]),
    previewRecord = ref<any>();

  const previewColumns = computed(
    () =>
      preview.value?.compoundDisplay?.all ||
      compoundColumns(previewRows.value, preview.value?.policy?.fields?.compound || [])
  );

  const candidateBusy = ref(false),
    candidateIssue = ref('');

  const appliedCandidate = ref<{
    libraryId: string;
    keyword: string;
    classIds: number[];
    categoryKey: string;
  }>();

  function candidateCriteria() {
    return {
      libraryId: libraryId.value,
      keyword: keyword.value.trim(),
      classIds: [...classIds.value],
      categoryKey: categoryKey.value
    };
  }

  const candidateReady = computed(
    () =>
      !candidateBusy.value &&
      !candidateIssue.value &&
      !!appliedCandidate.value &&
      JSON.stringify(appliedCandidate.value) === JSON.stringify(candidateCriteria())
  );

  const selectedCandidateCount = computed(() =>
    allMatching.value ? candidates.value.total : compoundIds.value.length
  );

  const candidateSelection = computed(() => {
    if (!candidateReady.value || !appliedCandidate.value || !selectedCandidateCount.value)
      return undefined;
    return {
      ...appliedCandidate.value,
      revision: candidates.value.revision,
      displayName: displayName.value.trim(),
      onlySelected: !allMatching.value,
      compoundIds: allMatching.value ? [] : [...compoundIds.value],
      estimatedCount: selectedCandidateCount.value
    };
  });

  const scopeNeedsUpdate = computed(() => {
    if (!allMatching.value && !compoundIds.value.length) return false;
    const selection = candidateSelection.value;
    if (!selection) return true;
    const saved = draft.selections.find((item: any) => item.libraryId === selection.libraryId);
    if (!saved) return true;
    return Object.entries(selection).some(
      ([key, value]) => JSON.stringify(saved[key]) !== JSON.stringify(value)
    );
  });

  let timer: ReturnType<typeof setInterval> | undefined,
    live = true,
    candidateGeneration = 0,
    previewGeneration = 0;

  let listing: Promise<void> | undefined;

  const tenantName = (id: string): string =>
    state.value.tenants.find((t: any) => t.id === id)?.name || '未知客户';

  const credentials = ref<InstanceType<typeof CredentialDialog>>();

  const {
    releaseQuery,
    releaseCustomer,
    releaseStatus,
    deletedReleases,
    filteredReleases,
    releaseStats,
    selectStat
  } = useReleaseFilter(state, tab, tenantName);

  onBeforeRouteLeave(async () => {
    if (!wizard.value || JSON.stringify(draft) === wizardInitial.value) return true;
    try {
      await ElMessageBox.confirm('是否保存交付草稿后退出？', '存在未保存草稿', {
        confirmButtonText: '保存草稿',
        cancelButtonText: '放弃修改',
        distinguishCancelAndClose: true
      });
      return await saveDraft();
    } catch (error) {
      return error === 'cancel';
    }
  });

  async function call(method: string, route: string, body?: any): Promise<any> {
    return request(method, route, body);
  }

  async function refresh(): Promise<void> {
    if (listing) return listing;
    listing = refreshLists();
    return listing;
  }

  async function refreshLists(): Promise<void> {
    try {
      const [s, l] = await Promise.all([
        call('GET', '/admin/state'),
        call('GET', '/admin/libraries')
      ]);
      if (live) {
        state.value = s;
        libraries.value = l;
        error.value = '';
        if (autoPreviewJob.value) {
          const job = s.jobs.find((j: any) => j.id === autoPreviewJob.value);
          if (job?.state === 'ready') {
            autoPreviewJob.value = '';
            const release = s.releases.find((r: any) => r.id === job.releaseId);
            if (release) await openPreview(release);
          } else if (job?.state === 'failed') autoPreviewJob.value = '';
        }
      }
    } catch (e) {
      if (live) error.value = String(e);
    } finally {
      listing = undefined;
    }
  }

  function customerSuggestions(query: string, done: (rows: any[]) => void): void {
    const key = query.trim().normalize('NFKC').toLocaleLowerCase();
    done(
      key
        ? state.value.tenants
            .filter((t: any) => t.name.normalize('NFKC').toLocaleLowerCase().includes(key))
            .map((t: any) => {
              const releases = state.value.releases.filter((r: any) => r.tenantId === t.id);
              const latest = releases[releases.length - 1];
              return {
                value: t.name,
                tenantId: t.id,
                detail: latest ? `最近交付：${latest.title} · ${latest.version}` : '沿用已有客户'
              };
            })
        : []
    );
  }

  const matchingCustomers = computed(() =>
    state.value.tenants.filter(
      (t: any) =>
        t.name.trim().normalize('NFKC').toLocaleLowerCase() ===
        draft.customerName.trim().normalize('NFKC').toLocaleLowerCase()
    )
  );

  const customerHint = computed(() =>
    draft.tenantId || matchingCustomers.value.length === 1
      ? '将沿用该客户的交付记录。'
      : matchingCustomers.value.length > 1
        ? '存在同名客户，请从输入提示中确认要沿用的客户。'
        : draft.customerName.trim()
          ? '生成草稿时自动建立客户记录，无需提前创建。'
          : '填写客户名称；已有客户可从输入提示中沿用。'
  );

  function completePolicy(policy: any): any {
    const features = {
      classification: false,
      classificationSubdivide: true,
      personalImport: true,
      personalDelete: true,
      personalRestore: true,
      ...policy?.features,
      offline: false
    };
    if (!features.chromatograms && !features.experiments) features.checks = false;
    if (!features.checks) features.review = false;
    const fields = Object.fromEntries(
      Object.keys(schema.value.fields).map((group) => [
        group,
        [
          ...(policy?.fields?.[group] ||
            (group === 'classification' ? ['categories', 'status', 'source_labels'] : []))
        ]
      ])
    );
    if (schema.value.fields.compound?.main_name && !fields.compound.includes('main_name'))
      fields.compound.unshift('main_name');
    return {
      presentation: {
        mode: 'standard',
        listFields: [],
        detailFields: [],
        columns: [],
        ...policy?.presentation
      },
      classification: {
        tagDepth:
          policy?.classification?.tagDepth ??
          (policy?.classification?.sourceLabelDepth
            ? Math.max(0, policy.classification.sourceLabelDepth - 1)
            : 0),
        sourceLabelDepth: policy?.classification?.sourceLabelDepth ?? 0,
        navigationDepth:
          policy?.classification?.navigationDepth ??
          (policy?.features?.classificationSubdivide === false ? 1 : 2)
      },
      fields,
      features
    };
  }

  function newDeliveryPolicy(): any {
    return completePolicy({
      fields: { classification: [] },
      features: {
        classificationSubdivide: false,
        personalImport: false,
        personalDelete: false,
        personalRestore: false
      }
    });
  }

  async function loadConfiguration(r: any): Promise<any> {
    return call('GET', `/admin/releases/${r.id}/configuration`);
  }

  async function viewConfiguration(r: any): Promise<void> {
    try {
      configView.value = { ...(await loadConfiguration(r)), release: r };
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  async function startWizard(r?: any): Promise<void> {
    if (!schema.value.accessCapabilities) {
      ElMessage.error('交付服务需要更新到本版后才能创建或重新配置');
      return;
    }
    try {
      const saved = r ? await loadConfiguration(r) : null;
      draftId.value = '';
      draftRevision.value = 0;
      Object.assign(draft, {
        title: saved?.title || '',
        tenantId: saved?.tenantId || '',
        customerName: saved?.customerName || '',
        replacesId: r?.id || null,
        expectedRevision: saved?.revision || null,
        offlineUsername: saved?.offlineUsername || '',
        deliveryAt: saved?.deliveryAt || new Date().toISOString(),
        expiresAt: saved?.expiresAt || '',
        notes: saved?.notes || '',
        access: { mode: 'offline', offlineCredentialId: saved?.access?.offlineCredentialId || '' },
        selections: saved ? clone(saved.selections) : [],
        policy: saved ? completePolicy(saved.policy) : newDeliveryPolicy()
      });
      libraryId.value = '';
      categoryKey.value = '';
      resetCandidates();
      deliveryGroupId.value = undefined;
      groupIssue.value = '';
      loginAccount.username = saved?.offlineUsername || saved?.onlineUsername || '';
      loginAccount.password = '';
      loginAccount.passwordConfirm = '';
      fieldGroup.value = 'compound';
      fieldSearch.value = '';
      selectedOnly.value = false;
      step.value = 0;
      wizardInitial.value = JSON.stringify(draft);
      wizard.value = true;
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  const candidateCategories = computed(() => {
    const catalog = classificationCatalog(candidates.value.categories || []);
    const nodes = new Map<string, { key: string; label: string; children: any[] }>();
    for (const item of catalog) {
      const key = classificationKey(item);
      nodes.set(key, { key, label: item.category_name, children: [] });
    }
    const axes = new Map<string, { key: string; label: string; children: any[] }>();
    for (const item of catalog) {
      const node = nodes.get(classificationKey(item))!;
      if (item.parent_code) {
        nodes.get(JSON.stringify([item.namespace, item.parent_code]))?.children.push(node);
        continue;
      }
      const key = 'axis:' + item.axis;
      if (!axes.has(key))
        axes.set(key, {
          key,
          label: classificationAxes[item.axis as keyof typeof classificationAxes],
          children: []
        });
      axes.get(key)!.children.push(node);
    }
    return [...axes.values()];
  });

  watch(
    () => draft.customerName,
    () => {
      if (draft.access?.offlineCredentialId) return;
      const customer =
        state.value.tenants.find((t: any) => t.id === draft.tenantId) ||
        (matchingCustomers.value.length === 1 && matchingCustomers.value[0]);
      if (!customer) return;
      const options = (state.value.offlineCredentials || []).filter(
          (c: any) => c.tenantId === customer.id
        ),
        credential = options[options.length - 1];
      if (credential) {
        draft.tenantId = customer.id;
        draft.access = { mode: 'offline', offlineCredentialId: credential.id };
        draft.offlineUsername = credential.username;
        loginAccount.username = credential.username;
      }
    }
  );

  const accessIssues = computed(() =>
    draft.access?.offlineCredentialId
      ? []
      : [loginAccountIssue.value || '请点击「保存客户账号密码」']
  );

  function accessLabel(mode: string): string {
    return mode === 'offline'
      ? '账号密码登录 · 安装包内置数据'
      : '旧版交付；重新配置后使用安装包内置数据';
  }

  async function createAccessAccount(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      const result = await call('POST', '/admin/access-credentials', {
        ...loginAccount,
        mode: 'offline',
        customerName: draft.customerName,
        tenantId: draft.tenantId || undefined
      });
      draft.tenantId = result.tenantId;
      draft.access = { mode: 'offline', offlineCredentialId: result.access.offlineCredentialId };
      draft.offlineUsername = result.username;
      loginAccount.password = '';
      loginAccount.passwordConfirm = '';
      await refresh();
      ElMessage.success('客户账号密码已保存；生成安装包后即可使用');
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }

  const visibleFieldOptions = computed(() =>
    Object.entries(schema.value.fields[fieldGroup.value] || {}).filter(
      ([key, label]) =>
        (!fieldSearch.value.trim() ||
          String(label).toLowerCase().includes(fieldSearch.value.trim().toLowerCase())) &&
        (!selectedOnly.value || (draft.policy.fields[fieldGroup.value] || []).includes(key))
    )
  );

  function chooseVisibleFields(checked: boolean): void {
    const group = fieldGroup.value,
      chosen = new Set<string>(draft.policy.fields[group] || []);
    for (const [key] of visibleFieldOptions.value) {
      if (checked) chosen.add(key);
      else if (group !== 'compound' || key !== 'main_name') chosen.delete(key);
    }
    draft.policy.fields[group] = [...chosen];
  }

  const featureGroups = [
    {
      name: '查询与查看',
      keys: [
        'classification',
        'spectra',
        'lc',
        'chromatograms',
        'experiments',
        'favorite',
        'groups'
      ]
    },
    {
      name: '内置数据管理（仅客户本机）',
      keys: ['deleteRecords', 'restoreRecords', 'purgeRecords']
    },
    {
      name: '个人数据',
      keys: ['personalImport', 'personalDelete', 'personalRestore', 'personalPurge']
    },
    { name: '数据导出与检查', keys: ['export'] }
  ];

  const canCheckData = computed(
    () => !!(draft.policy.features.chromatograms || draft.policy.features.experiments)
  );

  watch([canCheckData, () => draft.policy.features.checks], ([available, checks]) => {
    if (!available) draft.policy.features.checks = false;
    if (!available || !checks) draft.policy.features.review = false;
  });

  watch(
    () => [
      draft.policy.features.restoreRecords,
      draft.policy.features.purgeRecords,
      draft.policy.features.personalRestore,
      draft.policy.features.personalPurge
    ],
    () => {
      const f = draft.policy.features;
      if (f.restoreRecords || f.purgeRecords) f.deleteRecords = true;
      if (f.personalRestore || f.personalPurge) f.personalDelete = true;
    }
  );

  watch(
    () => JSON.stringify(draft.policy),
    () => {
      const p = draft.policy;
      if (!p?.fields || !p.features) return;
      const allowed = new Set(
        Object.entries(p.fields).flatMap(([g, keys]) => (keys as string[]).map((k) => g + '.' + k))
      );
      if (p.presentation)
        for (const key of ['listFields', 'detailFields', 'columns'])
          p.presentation[key] = (p.presentation[key] || []).filter((id: string) => allowed.has(id));
      const add = (group: string, key: string): void => {
        p.fields[group] ||= [];
        if (!p.fields[group].includes(key)) p.fields[group].push(key);
      };
      if (p.fields.lc?.includes('retention_time')) add('lc', 'retention_time_unit');
      if (p.fields.ms?.includes('ce')) add('ms', 'ce_unit');
      if (p.fields.ms?.includes('ce_unit')) add('ms', 'ce_unit_source');
      if (p.fields.chromatogram?.includes('points')) add('chromatogram', 'time_unit');
      if (p.features.classificationSubdivide) {
        add('classification', 'categories');
        add('classification', 'source_labels');
      }
      if (p.fields.classification?.includes('status')) add('classification', 'categories');
    }
  );

  function resetCandidates(): void {
    ++candidateGeneration;
    candidateIssue.value = '';
    candidateBusy.value = false;
    appliedCandidate.value = undefined;
    candidates.value = { rows: [], total: 0, classes: [] };
    clearCandidateSelection();
  }

  function clearCandidateSelection(): void {
    allMatching.value = false;
    compoundIds.value = [];
  }

  function toggleAllMatching(): void {
    if (allMatching.value) {
      clearCandidateSelection();
      return;
    }
    if (!candidateReady.value || !candidates.value.total) return;
    allMatching.value = true;
    compoundIds.value = [];
  }

  async function selectLibrary(): Promise<void> {
    resetCandidates();
    keyword.value = '';
    classIds.value = [];
    categoryKey.value = '';
    displayName.value = libraries.value.find((l) => l.id === libraryId.value)?.title || '';
    candidatePage.value = 1;
    await searchCandidates();
  }

  async function searchCandidates(): Promise<void> {
    if (!libraryId.value) return;
    const own = ++candidateGeneration,
      criteria = candidateCriteria();
    const previous = appliedCandidate.value,
      previousRevision = candidates.value.revision;
    candidateBusy.value = true;
    candidateIssue.value = '';
    try {
      const result = await call('POST', '/admin/candidates', {
        ...criteria,
        page: candidatePage.value
      });
      if (own !== candidateGeneration) return;
      if (
        previous &&
        (JSON.stringify(previous) !== JSON.stringify(criteria) ||
          (previousRevision && result.revision !== previousRevision))
      )
        clearCandidateSelection();
      candidates.value = result;
      appliedCandidate.value = criteria;
    } catch (error) {
      if (own === candidateGeneration) {
        candidateIssue.value = String(error);
        candidates.value = { ...candidates.value, rows: [], total: 0 };
      }
    } finally {
      if (own === candidateGeneration) candidateBusy.value = false;
    }
  }

  function toggleCompound(id: number, checked: any): void {
    if (!candidateReady.value || allMatching.value) return;
    compoundIds.value = checked
      ? [...new Set([...compoundIds.value, Number(id)])]
      : compoundIds.value.filter((x) => x !== Number(id));
  }

  async function editSelection(selection: any): Promise<void> {
    resetCandidates();
    libraryId.value = selection.libraryId;
    keyword.value = selection.keyword || '';
    classIds.value = [...(selection.classIds || [])];
    categoryKey.value = selection.categoryKey || '';
    compoundIds.value = [...(selection.compoundIds || [])];
    allMatching.value = !selection.onlySelected;
    displayName.value = selection.displayName;
    candidatePage.value = 1;
    appliedCandidate.value = candidateCriteria();
    candidates.value = { ...candidates.value, revision: selection.revision };
    await searchCandidates();
  }

  function addSelection(): void {
    const selection = candidateSelection.value;
    if (!selection) {
      ElMessage.warning('请先查询并选择需要交付的记录');
      return;
    }
    if (
      !selection.displayName ||
      draft.selections.some(
        (s: any) => s.libraryId !== selection.libraryId && s.displayName === selection.displayName
      )
    ) {
      ElMessage.warning('请为每个交付库设置不同的数据库显示名称');
      return;
    }
    const index = draft.selections.findIndex((s: any) => s.libraryId === selection.libraryId);
    if (index >= 0) draft.selections[index] = selection;
    else draft.selections.push(selection);
    ElMessage.success(index >= 0 ? '已更新交付范围' : '已加入交付范围');
  }

  watch([wizard, step], async ([open, activeStep], _, onCleanup) => {
    if (!open || activeStep !== 1) return;
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    try {
      const groups = await request('GET', '/admin/groups');
      if (!cancelled) deliveryGroups.value = groups;
    } catch (error) {
      if (!cancelled) groupIssue.value = `无法读取自建分组。${String(error)}`;
    }
  });

  async function addGroupSelection(): Promise<void> {
    const group = deliveryGroups.value.find((item) => item.id === deliveryGroupId.value);
    if (!group || groupBusy.value || scopeNeedsUpdate.value) return;
    const original = JSON.stringify(draft.selections);
    groupBusy.value = true;
    groupIssue.value = '';
    try {
      const members = await request('POST', '/admin/groups', { action: 'members', id: group.id });
      const selections = await addDeliveryGroup(
        members,
        libraries.value,
        JSON.parse(original),
        (criteria) => call('POST', '/admin/candidates', criteria)
      );
      if (
        !wizard.value ||
        step.value !== 1 ||
        original !== JSON.stringify(draft.selections) ||
        scopeNeedsUpdate.value
      )
        throw new Error('当前交付范围已变化，请重新加入分组');
      draft.selections = selections;
      resetCandidates();
      libraryId.value = '';
      ElMessage.success(`已将「${group.class_name}」整组加入交付范围`);
    } catch (error) {
      groupIssue.value = String(error);
    } finally {
      groupBusy.value = false;
    }
  }

  function groupVisible(group: string): boolean {
    const f = draft.policy.features;
    return (
      group === 'compound' ||
      group === 'classification' ||
      group === 'source' ||
      (['ms', 'spectrum'].includes(group) && f.spectra) ||
      (group === 'lc' && f.lc) ||
      (group === 'chromatogram' && f.chromatograms) ||
      (group === 'experiment' && f.experiments)
    );
  }

  watch(
    () => groupVisible(fieldGroup.value),
    (visible) => {
      if (!visible) fieldGroup.value = 'compound';
    }
  );

  const policyIssues = computed(() => {
    const f = draft.policy.features,
      fields = draft.policy.fields,
      issues: string[] = [];
    if (!(fields.compound || []).includes('main_name')) issues.push('在「基本信息」中选择「名称」');
    if ((f.restoreRecords || f.purgeRecords) && !f.deleteRecords)
      issues.push('恢复及彻底删除内置数据需要开放删除');
    if ((f.personalRestore || f.personalPurge) && !f.personalDelete)
      issues.push('恢复及彻底删除个人数据需要开放删除');
    if (f.review && !f.checks) issues.push('人工复核需要同时开放检查结果');
    if (f.checks && !f.chromatograms && !f.experiments) issues.push('检查结果需要色谱或测定数据');
    if (f.offline && !f.export) issues.push('离线交付需要允许导出，已交付文件不能远程收回');
    if (
      (fields.chromatogram || []).includes('points') &&
      !(fields.chromatogram || []).includes('time_unit') &&
      f.chromatograms
    )
      issues.push('在「色谱图」中勾选「时间单位」');
    if (f.checks && f.chromatograms && !(fields.chromatogram || []).includes('points'))
      issues.push('在「色谱图」中勾选「数值曲线」，以生成色谱检查结果');
    if (
      f.checks &&
      f.experiments &&
      !['measurement', 'ratio'].some((k) => (fields.experiment || []).includes(k))
    )
      issues.push('在「测定结果」中勾选「测定值及单位」或「离子比及规则」');
    if (f.spectra && !fields.ms?.length && !fields.spectrum?.length)
      issues.push('在「质谱方法」或「谱图」中至少勾选一个字段');
    if (f.lc && !fields.lc?.length) issues.push('在「液相方法」中至少勾选一个字段');
    if (f.chromatograms && !fields.chromatogram?.length && !f.checks)
      issues.push('在「色谱图」中至少勾选一个字段');
    if (f.experiments && !fields.experiment?.length && !f.checks)
      issues.push('在「测定结果」中至少勾选一个字段');
    return issues;
  });

  const nameIssues = computed(() => {
    const issues: string[] = [];
    if (!draft.customerName?.trim()) issues.push('请填写客户名称');
    else if (!draft.tenantId && matchingCustomers.value.length > 1)
      issues.push('请从客户名称的下拉建议中选择一个同名客户');
    if (!draft.deliveryAt || !Number.isFinite(Date.parse(draft.deliveryAt)))
      issues.push('请选择有效的交付时间');
    return issues;
  });

  const scopeIssues = computed(() => {
    if (groupBusy.value) return ['正在核对自建分组的记录'];
    if (scopeNeedsUpdate.value) return ['请点击「加入／更新交付范围」，应用当前选择'];
    return draft.selections?.length ? [] : ['请将数据库筛选结果或自建分组加入交付范围'];
  });

  const wizardIssues = computed(() => {
    switch (step.value) {
      case 0:
        return nameIssues.value;
      case 1:
        return scopeIssues.value;
      case 3:
        return policyIssues.value;
      case 4:
        return accessIssues.value;
      case 5:
        return [
          ...nameIssues.value,
          ...scopeIssues.value,
          ...policyIssues.value,
          ...accessIssues.value
        ];
      default:
        return [];
    }
  });

  const actionLabels: Record<string, string> = {
    'delete-delivery-draft': '删除配置草稿',
    'configure-access': '配置客户登录',
    'view-credentials': '查看客户凭据',
    'create-customer': '建立客户记录',
    'create-user': '创建账号',
    'update-user': '更新账号',
    login: '登录',
    'change-password': '修改密码',
    'build-release': '生成交付草稿',
    'publish-release': '发布交付',
    'revoke-release': '撤销授权',
    'delete-release': '移入回收站',
    'restore-release': '恢复为草稿',
    'purge-release': '彻底删除版本',
    'supersede-release': '替换旧版本',
    'register-file-source': '注册文件数据库',
    'relink-file-source': '重新关联文件库',
    'file-record-delete': '删除源库化合物',
    'file-record-restore': '恢复源库化合物',
    'file-record-purge': '彻底删除源库化合物',
    'prepare-package': '准备客户安装包',
    review: '提交人工复核',
    export: '导出数据'
  };

  const groupNames: Record<string, string> = {
    classification: '化合物分类',
    compound: '基本信息',
    ms: '质谱方法',
    lc: '液相方法',
    spectrum: '谱图',
    chromatogram: '色谱图',
    experiment: '测定结果',
    source: '来源说明'
  };

  function fieldCount(group: string): string {
    return `${(draft.policy.fields[group] || []).length}/${Object.keys(schema.value.fields[group] || {}).length}`;
  }

  async function saveDraft(): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    try {
      const saved = await call('POST', '/admin/drafts', {
        ...clone(draft),
        id: draftId.value || undefined,
        revision: draftRevision.value
      });
      draftId.value = saved.id;
      draftRevision.value = saved.revision;
      await refresh();
      wizardInitial.value = JSON.stringify(draft);
      ElMessage.success('草稿已保存，可稍后继续');
      return true;
    } catch (e) {
      ElMessage.error(String(e));
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function deleteDraft(saved: any): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      const name = saved.customerName?.trim() || '未命名客户';
      await ElMessageBox.confirm('删除「' + name + '」的配置草稿？', '删除配置草稿', {
        type: 'warning',
        confirmButtonText: '删除草稿',
        cancelButtonText: '取消'
      });
      await call('POST', '/admin/drafts/delete', { id: saved.id, revision: saved.revision });
      await listing;
      state.value.drafts = (state.value.drafts || []).filter((item: any) => item.id !== saved.id);
      await refresh();
      ElMessage.success('配置草稿已删除');
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') {
        ElMessage.error(String(e));
        await refresh();
      }
    } finally {
      busy.value = false;
    }
  }

  async function resumeDraft(saved: any): Promise<void> {
    libraryId.value = '';
    categoryKey.value = '';
    resetCandidates();
    Object.assign(draft, clone(saved), {
      customerName: saved.customerName || '',
      tenantId: saved.tenantId || '',
      replacesId: saved.replacesId || null,
      expectedRevision: saved.expectedRevision || null,
      deliveryAt: saved.deliveryAt || '',
      expiresAt: saved.expiresAt || '',
      notes: saved.notes || '',
      offlineUsername: saved.offlineUsername || '',
      selections: clone(saved.selections || []),
      access: { mode: 'offline', offlineCredentialId: saved.access?.offlineCredentialId || '' },
      policy: saved.policy ? completePolicy(saved.policy) : newDeliveryPolicy()
    });
    fieldGroup.value = 'compound';
    fieldSearch.value = '';
    selectedOnly.value = false;
    draftId.value = saved.id;
    draftRevision.value = saved.revision;
    loginAccount.username = saved.offlineUsername || '';
    loginAccount.password = '';
    loginAccount.passwordConfirm = '';
    step.value = 0;
    wizardInitial.value = JSON.stringify(draft);
    wizard.value = true;
  }

  async function leaveWizard(done?: () => void): Promise<void> {
    if (busy.value) return;
    if (JSON.stringify(draft) === wizardInitial.value) {
      if (done) done();
      else wizard.value = false;
      return;
    }
    try {
      await ElMessageBox.confirm('是否保存当前配置草稿？', '离开交付配置', {
        confirmButtonText: '保存草稿',
        cancelButtonText: '放弃本次修改',
        distinguishCancelAndClose: true
      });
      if (await saveDraft()) {
        if (done) done();
        else wizard.value = false;
      }
    } catch (e) {
      if (e === 'cancel') {
        if (done) done();
        else wizard.value = false;
      }
    }
  }

  async function build(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      if (wizardIssues.value.length) throw new Error(wizardIssues.value.join('；'));
      const job = await call('POST', '/admin/releases', {
        ...draft,
        draftId: draftId.value,
        draftRevision: draftRevision.value,
        title: draft.customerName,
        deliveryAt: new Date(draft.deliveryAt).toISOString()
      });
      autoPreviewJob.value = job.id;
      wizard.value = false;
      tab.value = 'releases';
      await refresh();
      ElMessage.success('正在准备预览内容，完成后核对并发布交付版本。');
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }

  async function openPreview(r: any): Promise<void> {
    const own = ++previewGeneration;
    previewRecord.value = undefined;
    try {
      const result = await call('GET', `/admin/releases/${r.id}/records`);
      if (own === previewGeneration) {
        preview.value = { ...result.manifest, tenantId: r.tenantId };
        previewRows.value = result.rows;
      }
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  async function openPreviewRecord(r: any): Promise<void> {
    const own = ++previewGeneration;
    try {
      const result = await call('GET', `/admin/releases/${preview.value.id}/records/${r.id}`);
      if (own === previewGeneration) previewRecord.value = result;
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  async function revoke(r: any): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `撤销「${r.title}」的在线访问？已导出的文件和离线包无法远程收回。`,
        '撤销授权'
      );
      await call('POST', `/admin/releases/${r.id}/revoke`, {});
      await refresh();
      ElMessage.success('已撤销在线授权');
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') ElMessage.error(String(e));
    }
  }

  async function manageRelease(r: any, action: 'delete' | 'restore' | 'purge'): Promise<void> {
    if (busy.value) return;
    try {
      if (action === 'restore') {
        await ElMessageBox.confirm(
          `将「${r.title} ${r.version}」恢复为草稿？核对后可重新生成安装包。`,
          '恢复交付版本',
          { confirmButtonText: '恢复为草稿', cancelButtonText: '取消', type: 'info' }
        );
      } else {
        await ElMessageBox.confirm(
          `是否确认删除「${r.title} ${r.version}」？${action === 'purge' ? '删除后无法恢复。' : '删除后将进入回收站。'}`,
          '确认删除',
          {
            confirmButtonText: '是',
            cancelButtonText: '否',
            type: 'warning',
            closeOnClickModal: false,
            autofocus: false,
            customClass: 'release-delete-confirm'
          }
        );
      }
      busy.value = true;
      const result = await call('POST', `/admin/releases/${r.id}/${action}`, {
        confirmation: action === 'purge' ? true : undefined
      });
      if (preview.value?.id === r.id) {
        preview.value = undefined;
        previewRecord.value = undefined;
        ++previewGeneration;
      }
      await refresh();
      if (result.cleanupPending)
        ElMessage.warning('版本已删除，服务器快照文件清理未完成，请联系管理员处理');
      else
        ElMessage.success(
          action === 'delete'
            ? '已移入回收站'
            : action === 'restore'
              ? '已恢复为草稿，可保存配置并预览'
              : '已彻底删除此交付版本'
        );
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }

  const installerId = ref('');
  const installerProgress = ref<number>();
  async function generateInstaller(release: DeliveryState['releases'][number]): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    let published = false;
    try {
      if (release.state === 'draft') {
        await ElMessageBox.confirm(
          `「${release.title}」仍是草稿，发布后将生成并下载客户 MSI。确认发布？`,
          '发布并生成客户 MSI',
          { confirmButtonText: '发布并生成', cancelButtonText: '取消' }
        );
        if (!live) return;
        await request('POST', `/admin/releases/${release.id}/publish`, {});
        published = true;
      }
      installerId.value = release.id;
      installerProgress.value = undefined;
      await downloadInstaller(release.id, (percent) => { installerProgress.value = percent; });
      ElMessage.success('客户 MSI 已生成，请在浏览器下载列表中查看');
    } catch (error) {
      if (error === 'cancel' || error === 'close') return;
      const reason = error instanceof Error ? error.message : String(error);
      ElMessage.error(`${published ? '交付已发布，' : ''}生成或下载 MSI 失败：${reason}`);
    } finally {
      const attempted = !!installerId.value;
      installerId.value = '';
      busy.value = false;
      if (live && attempted) await refresh();
    }
  }

  async function publishRelease(r: any): Promise<void> {
    if (r?.state !== 'draft') {
      ElMessage.info('仅草稿可以发布');
      return;
    }
    busy.value = true;
    try {
      await request('POST', `/admin/releases/${r.id}/publish`, {});
      preview.value = undefined;
      ElMessage.success('已发布交付版本');
      await refresh();
    } catch (error) {
      ElMessage.error(String(error));
    } finally {
      busy.value = false;
    }
    return;
  }

  onMounted(async () => {
    try {
      schema.value = await call('GET', '/schema');
    } catch (e) {
      error.value = String(e);
    }
    if (!live) return;
    await refresh();
    if (!live) return;
    timer = setInterval(() => {
      void refresh();
    }, 5000);
  });

  onUnmounted(() => {
    live = false;
    ++candidateGeneration;
    ++previewGeneration;
    clearInterval(timer);
  });
  return {
    error,
    releaseStates,
    tab,
    busy,
    schema,
    state,
    libraries,
    wizard,
    step,
    draft,
    categoryKey,
    libraryId,
    keyword,
    classIds,
    candidatePage,
    candidates,
    compoundIds,
    allMatching,
    displayName,
    deliveryGroups,
    deliveryGroupId,
    groupBusy,
    groupIssue,
    configView,
    fieldGroup,
    fieldSearch,
    selectedOnly,
    loginAccount,
    loginAccountIssue,
    preview,
    previewRows,
    previewRecord,
    previewColumns,
    candidateBusy,
    candidateIssue,
    candidateReady,
    selectedCandidateCount,
    candidateSelection,
    scopeNeedsUpdate,
    live,
    previewGeneration,
    tenantName,
    credentials,
    releaseQuery,
    releaseCustomer,
    releaseStatus,
    deletedReleases,
    filteredReleases,
    releaseStats,
    selectStat,
    customerSuggestions,
    customerHint,
    viewConfiguration,
    startWizard,
    candidateCategories,
    accessLabel,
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
    actionLabels,
    groupNames,
    fieldCount,
    saveDraft,
    deleteDraft,
    resumeDraft,
    leaveWizard,
    build,
    openPreview,
    openPreviewRecord,
    revoke,
    manageRelease,
    publishRelease,
    generateInstaller,
    installerId,
    installerProgress
  };
}
export type ViewModel = ReturnType<typeof useDelivery>;
