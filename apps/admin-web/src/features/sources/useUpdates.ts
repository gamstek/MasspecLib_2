import { computed, nextTick, onUnmounted, ref } from 'vue';

import { call as request } from '../../api/http';

import { sourceDraft, pickSource } from './draft';

import { ElMessage, ElMessageBox } from 'element-plus';
import type { Archive, Source, Task, Row, Batch, UpdateRow } from './types';
export type UpdateEvent = { (e: 'staged'): void; (e: 'openLibrary', id: string): void };
export function useUpdates(emit: UpdateEvent) {
  async function call<T>(action: string, data: object = {}): Promise<T> {
    const route = '/admin/source-updates/' + action;
    if (action === 'publish') {
      sourceDraft.value = { id: crypto.randomUUID(), body: data as import('./draft').SourceChange };
      return { staged: true } as T;
    }
    return request('POST', route, data);
  }

  const visible = ref(false),
    adding = ref(false),
    busy = ref(false),
    issue = ref(''),
    tasks = ref<Task[]>([]),
    sources = ref<Source[]>([]),
    libraries = ref<{ libraryId: string; title: string }[]>([]),
    scopes = ref<string[]>([]);

  const sourceId = ref('1'),
    scope = ref('AAFC'),
    libraryId = ref(''),
    active = ref<Task>(),
    batch = ref<Batch>(),
    selection = ref<string[]>([]),
    showAll = ref(false),
    page = ref(1);

  const source = computed(() => sources.value.find((s) => s.id === sourceId.value));

  const canAutoUpdate = (source?: Source): boolean =>
    source?.canAutoUpdate ??
    ['massbank', 'gnps', 'msdial', 'msnlib', 'file'].includes(source?.adapter || '');

  const automaticSources = computed(() => sources.value.filter(canAutoUpdate));

  const manualSources = computed(() => sources.value.filter((item) => !canAutoUpdate(item)));

  const manualTasks = computed(
    () =>
      new Map(
        tasks.value
          .filter((task) => !task.uploaded && task.checkable === false)
          .map((task) => [task.sourceId, task])
      )
  );

  const tasksBySource = computed(() => {
    const index = new Map<string, Task[]>();
    for (const task of tasks.value) {
      if (task.uploaded || task.checkable === false) continue;
      let list = index.get(task.sourceId);
      if (!list) {
        list = [];
        index.set(task.sourceId, list);
      }
      list.push(task);
    }
    return index;
  });

  const sourceSearch = ref(''),
    updateTab = ref<'auto' | 'manual'>('auto');

  const updateTabs = computed(() => [
    { name: 'auto', label: `自动更新数据库（${automaticSources.value.length}）` },
    { name: 'manual', label: `手动更新（${manualSources.value.length}）` }
  ]);

  const automaticRows = computed<UpdateRow[]>(() => {
    const keyword = sourceSearch.value.trim().toLowerCase();
    return automaticSources.value
      .filter((item) => item.name.toLowerCase().includes(keyword))
      .flatMap((item) => {
        const configured = tasksBySource.value.get(item.id);
        return configured?.length
          ? configured.map((task) => ({ key: task.id, name: item.name, source: item, task }))
          : [{ key: 'source:' + item.id, name: item.name, source: item }];
      });
  });

  const manualRows = computed<UpdateRow[]>(() => [
    ...tasks.value
      .filter((task) => task.uploaded)
      .map((task) => ({ key: task.id, name: task.scope, task })),
    ...manualSources.value.map((item) => ({
      key: 'source:' + item.id,
      name: item.name,
      source: item
    }))
  ]);

  const visibleRows = computed(() =>
    updateTab.value === 'auto' ? automaticRows.value : manualRows.value
  );

  const showingBatch = computed(
    () =>
      !!batch.value &&
      !!active.value &&
      updateTab.value === (active.value.uploaded ? 'manual' : 'auto')
  );

  const scheduleTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'short',
    timeStyle: 'short'
  });

  const supported = computed(() => canAutoUpdate(source.value));

  const archive = ref<Archive>();

  function openArchive(): void {
    if (!archive.value) return;
    visible.value = false;
    emit('openLibrary', archive.value.libraryId);
  }

  const uploading = ref(false),
    uploadTarget = ref(''),
    uploadStatus = ref(''),
    inspecting = ref(false),
    inspection = ref<Record<string, unknown>>(),
    inspectionRow = ref<Row>();

  async function inspect(row: Row): Promise<void> {
    try {
      inspectionRow.value = row;
      inspection.value = await call('inspect', {
        taskId: active.value?.id,
        batchId: batch.value?.batchId,
        accession: row.accession
      });
      inspecting.value = true;
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  async function removeSource(task: Task): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `移除「${sourceName(task.sourceId)} / ${scopeName(task)}」？只移除更新来源配置和本批次文件，不删除已经发布到目标库的数据。`,
        '移除数据源',
        { confirmButtonText: '移除', cancelButtonText: '取消', type: 'warning' }
      );
      await call('remove', { id: task.id });
      if (active.value?.id === task.id) {
        active.value = undefined;
        batch.value = undefined;
        selection.value = [];
      }
      await refresh();
      ElMessage.success('数据源已移除');
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') ElMessage.error(String(e));
    }
  }

  async function deleteFailedBatch(task: Task): Promise<void> {
    try {
      await ElMessageBox.confirm('删除本次失败批次的临时文件、日志和断点数据？', '删除失败批次', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      });
      await call('delete-batch', { taskId: task.id, batchId: task.failedBatchId });
      await refresh();
      ElMessage.success('失败批次已删除');
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') ElMessage.error(String(e));
    }
  }

  function resetInspectionScroll(): void {
    nextTick(() => {
      const body = document.querySelector('.source-inspection-dialog .el-dialog__body');
      if (body) body.scrollTop = 0;
      document.querySelectorAll('.source-inspection-dialog pre').forEach((node) => {
        (node as HTMLElement).scrollTop = 0;
      });
    });
  }

  function toggleInspectionSelection(): void {
    const accession = inspectionRow.value?.accession;
    if (
      !accession ||
      !inspectionRow.value ||
      (!eligible(inspectionRow.value) && !reviewSelectable(inspectionRow.value))
    )
      return;
    selection.value = selection.value.includes(accession)
      ? selection.value.filter((id) => id !== accession)
      : [...selection.value, accession];
  }

  const labels: Record<string, string> = {
    duplicate: '批次内重复',
    new: '新增化合物及谱图',
    attach: '向已有化合物补充谱图',
    merge: '仅补充来源（需手动勾选）',
    existing: '已存在',
    revision: '上游修订，需核对',
    review: '待确认',
    missing: '上游未再出现（保留正式记录）'
  };

  const eligible = (r: Row) => ['new', 'attach', 'merge'].includes(r.status);

  const reviewSelectable = (r: Row) => r.status === 'review';

  const selectable = (r: Row) => eligible(r) || reviewSelectable(r);

  const sourceName = (id: string) =>
    id === 'upload' ? '上传文件' : sources.value.find((s) => s.id === id)?.name || id;

  const targetName = (id: string) =>
    libraries.value.find((l) => l.libraryId === id)?.title || '目标库不可用';

  let timer: ReturnType<typeof setTimeout> | undefined,
    disposed = false;

  function stop(): void {
    clearTimeout(timer);
  }

  onUnmounted(() => {
    disposed = true;
    stop();
  });

  async function refresh(): Promise<void> {
    const r = await call<{
      tasks: Task[];
      catalog: Source[];
      libraries: { libraryId: string; title: string }[];
      gnpsScopes: string[];
      archive?: Archive;
    }>('list');
    if (disposed) return;
    const previous = new Map(tasks.value.map((task) => [task.id, task.archiveBatchId]));
    if (
      r.archive &&
      (!archive.value ||
        r.tasks.some(
          (task) => task.archiveBatchId && previous.get(task.id) !== task.archiveBatchId
        ))
    )
      emit('openLibrary', archive.value?.libraryId || '');
    archive.value = r.archive;
    tasks.value = r.tasks;
    sources.value = r.catalog;
    libraries.value = r.libraries;
    scopes.value = r.gnpsScopes;
    if (active.value) active.value = tasks.value.find((t) => t.id === active.value?.id);
    stop();
    const running = tasks.value.some((t) => t.running);
    if (visible.value && (running || tasks.value.some((t) => t.nextRunAt)))
      timer = setTimeout(
        () =>
          void refresh().catch((e) => {
            issue.value = String(e);
          }),
        running ? 2500 : 15000
      );
  }

  async function open(): Promise<void> {
    visible.value = true;
    issue.value = '';
    busy.value = true;
    try {
      await refresh();
    } catch (e) {
      issue.value = String(e);
    } finally {
      busy.value = false;
    }
  }

  const editingSource = ref<Task>();

  const scopedSource = ref<Source>();

  const availableScopes = (item?: Source) =>
    item?.scopes ?? (item?.adapter === 'gnps' ? scopes.value.map((id) => ({ id, label: id })) : []);

  const selectedScopes = computed(() => {
    const options = availableScopes(source.value);
    const used = new Set(
      tasksBySource.value
        .get(sourceId.value)
        ?.filter((task) => task.id !== editingSource.value?.id)
        .map((task) => task.scope)
    );
    return options.filter((item) => !used.has(item.id));
  });

  function resetScope(): void {
    scope.value =
      source.value?.adapter === 'massbank'
        ? tasksBySource.value.get(sourceId.value)?.some((task) => task.scope === 'AAFC')
          ? ''
          : 'AAFC'
        : selectedScopes.value[0]?.id || '';
  }

  function openSource(task?: Task, catalogSource?: Source): void {
    editingSource.value = task;
    scopedSource.value = catalogSource;
    sourceId.value = task?.sourceId || catalogSource?.id || automaticSources.value[0]?.id || '';
    const sharedTarget = tasks.value.find(
      (item) =>
        !item.uploaded && libraries.value.some((library) => library.libraryId === item.libraryId)
    );
    libraryId.value =
      task?.libraryId ||
      sharedTarget?.libraryId ||
      (libraries.value.length === 1 ? libraries.value[0].libraryId : '');
    resetScope();
    if (
      task?.scope &&
      (source.value?.adapter === 'massbank' ||
        selectedScopes.value.some((item) => item.id === task.scope))
    )
      scope.value = task.scope;
    adding.value = true;
  }

  function scopeName(task: Task): string {
    const preset = sources.value
      .find((item) => item.id === task.sourceId)
      ?.scopes?.find((item) => item.id === task.scope);
    return preset?.label || task.scope;
  }

  async function configure(): Promise<void> {
    busy.value = true;
    const existing = editingSource.value;
    try {
      await call('configure', {
        id: existing?.id,
        sourceId: sourceId.value,
        scope: scope.value,
        libraryId: libraryId.value,
        enabled: existing?.enabled
      });
      adding.value = false;
      updateTab.value = 'auto';
      await refresh();
      ElMessage.success(existing ? '更新设置已保存' : '已添加更新任务');
    } catch (error) {
      ElMessage.error(String(error));
    } finally {
      busy.value = false;
    }
  }

  async function upload(): Promise<void> {
    busy.value = true;
    uploadStatus.value = '请选择文件（JSON / MGF / MSP，最大 64 MB）';
    try {
      if (!uploadTarget.value) throw Error('请选择目标数据库');
      const picked = await pickSource();
      if (picked.cancelled) return;
      if (!picked.content || !picked.filename) throw Error('未选择文件');
      uploadStatus.value = '正在上传并解析文件，请稍候…';
      const result = await call<{
        taskId: string;
        batchId: string;
        libraryId: string;
        filename: string;
        spectra: number;
        compounds: number;
      }>('upload', {
        libraryId: uploadTarget.value,
        filename: picked.filename,
        content: picked.content
      });
      active.value = {
        id: result.taskId,
        sourceId: 'upload',
        scope: result.filename,
        libraryId: result.libraryId,
        enabled: true,
        uploaded: true,
        batchId: result.batchId,
        spectra: result.spectra,
        compounds: result.compounds
      };
      batch.value = undefined;
      uploadStatus.value = '正在与目标数据库比对…';
      await refresh();
      await view(active.value);
      updateTab.value = 'manual';
      uploading.value = false;
      ElMessage.success('文件已上传并完成比对，请核对差异');
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
      uploadStatus.value = '';
    }
  }

  async function selectAll(): Promise<void> {
    if (!batch.value || !active.value) return;
    busy.value = true;
    try {
      const r = await call<Batch>('compare', {
        taskId: active.value.id,
        batchId: batch.value.batchId,
        page: page.value,
        filter: showAll.value ? 'all' : 'actionable',
        selectAll: true
      });
      if (r.revision !== batch.value.revision) {
        selection.value = [];
        batch.value = r;
        throw Error('目标库已变化，请重新核对后选择');
      }
      selection.value = r.eligibleIds || [];
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }

  async function toggle(t: Task): Promise<void> {
    try {
      await call('configure', { ...t, enabled: !t.enabled });
      await refresh();
    } catch (e) {
      ElMessage.error(String(e));
    }
  }

  async function check(t: Task): Promise<void> {
    busy.value = true;
    try {
      await call('check', { taskId: t.id });
      batch.value = undefined;
      active.value = t;
      await refresh();
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }

  async function view(t?: Task): Promise<void> {
    if (t) {
      active.value = t;
      updateTab.value = t.uploaded ? 'manual' : 'auto';
      page.value = 1;
      showAll.value = false;
      selection.value = [];
    }
    if (!active.value?.batchId) return;
    busy.value = true;
    issue.value = '';
    try {
      const previous = batch.value?.revision;
      batch.value = await call<Batch>('compare', {
        taskId: active.value.id,
        batchId: active.value.batchId,
        page: page.value,
        filter: showAll.value ? 'all' : 'actionable'
      });
      page.value = batch.value.page;
      if (previous && previous !== batch.value.revision) {
        selection.value = [];
        ElMessage.warning('目标库已变化，已清空选择，请重新核对');
      }
    } catch (e) {
      batch.value = undefined;
      issue.value = String(e);
    } finally {
      busy.value = false;
    }
  }

  async function stage(): Promise<void> {
    if (!batch.value || !active.value) return;
    busy.value = true;
    try {
      const r = await call<{ staged?: boolean }>('publish', {
        taskId: active.value.id,
        batchId: batch.value.batchId,
        revision: batch.value.revision,
        selected: [...selection.value],
        confirmed: [
          ...selection.value.filter((id) =>
            batch.value?.rows.some((row) => row.accession === id && row.status === 'review')
          )
        ]
      });
      if (!r.staged) throw Error('未能加入待发布变更');
      visible.value = false;
      emit('staged');
      ElMessage.success('已加入待发布，发布后其他管理员可见');
    } catch (e) {
      ElMessage.error(String(e));
    } finally {
      busy.value = false;
    }
  }
  return {
    visible,
    adding,
    busy,
    issue,
    libraries,
    sourceId,
    scope,
    libraryId,
    active,
    batch,
    selection,
    showAll,
    page,
    source,
    automaticSources,
    manualTasks,
    sourceSearch,
    updateTab,
    updateTabs,
    visibleRows,
    showingBatch,
    scheduleTime,
    supported,
    archive,
    openArchive,
    uploading,
    uploadTarget,
    uploadStatus,
    inspecting,
    inspection,
    inspectionRow,
    inspect,
    removeSource,
    deleteFailedBatch,
    resetInspectionScroll,
    toggleInspectionSelection,
    labels,
    eligible,
    reviewSelectable,
    selectable,
    sourceName,
    targetName,
    stop,
    open,
    editingSource,
    scopedSource,
    selectedScopes,
    resetScope,
    openSource,
    scopeName,
    configure,
    upload,
    selectAll,
    toggle,
    check,
    view,
    stage
  };
}
export type ViewModel = ReturnType<typeof useUpdates>;
