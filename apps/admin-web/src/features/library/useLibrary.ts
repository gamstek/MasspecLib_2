import { ref, shallowRef, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { librariesApi as api } from '../../api/libraries';
import { sourceDraft } from '../sources/draft';
import type { Library, Change, Publication, SearchResult } from '../../api/contracts';
export function useLibrary() {
  const route = useRoute();
  const router = useRouter();
  const libraries = shallowRef<Library[]>([]),
    library = shallowRef<Library>(),
    result = shallowRef<SearchResult>(),
    detail = shallowRef();
  const term = ref(''),
    query = ref({}),
    trash = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref('');
  const filters = ref({});
  const groups = ref<Awaited<ReturnType<typeof api.groups>>>([]),
    groupName = ref('');
  const mode = ref(''),
    pending = shallowRef<Publication>(),
    selected = ref<number[]>([]),
    category = ref('');
  const writable = computed(
    () => library.value?.adapter === 'lds-cn' && !library.value.readOnly && !!result.value
  );
  const target = computed(() => pending.value?.body.title || library.value?.title);
  async function run(fn: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    notice.value = '';
    try {
      await fn();
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    } finally {
      busy.value = false;
    }
  }
  async function reload(preferred?: string) {
    const [files, availableGroups] = await Promise.all([api.list(), api.groups()]);
    groups.value = availableGroups;
    libraries.value = files.libraries;
    const ready = libraries.value.filter((l) => l.status === 'ready');
    await select(ready.find((l) => l.libraryId === preferred) || ready[0]);
  }
  async function select(item?: Library, recycled = false) {
    library.value = item;
    result.value = detail.value = undefined;
    term.value = '';
    query.value = {};
    filters.value = {};
    trash.value = recycled;
    selected.value = [];
    if (item) await search();
  }
  async function search(
    page = 1,
    criteria: {
      keyword?: string;
      polarity?: number;
      spectrumKind?: string;
      categoryKey?: string;
    } = { ...filters.value, keyword: term.value.trim() }
  ) {
    if (!library.value) return;
    const payload = { libraryId: library.value.libraryId, ...criteria, page, trash: trash.value };
    result.value = await api.search(payload);
    query.value = criteria;
    if (route.path === '/library') {
      await router.replace({
        path: '/library',
        query: {
          library: library.value.libraryId,
          page: page > 1 ? page : undefined,
          trash: trash.value ? '1' : undefined,
          q: criteria.keyword || undefined,
          polarity: criteria.polarity,
          kind: criteria.spectrumKind,
          category: criteria.categoryKey
        }
      });
    }
    selected.value = [];
    category.value = '';
  }
  async function addGroup() {
    if (!library.value) return;
    const result = await api.addGroup({
      action: 'add',
      name: groupName.value,
      libraryId: library.value.libraryId,
      ids: selected.value
    });
    notice.value = `「${groupName.value}」已有 ${result.count} 条，可在客户交付中整组加入。`;
    groups.value = await api.groups();
    selected.value = [];
  }
  async function across() {
    const keyword = term.value.trim();
    if (!keyword) throw Error('请输入跨库检索关键词');
    const matches: { item: Library; total: number }[] = [];
    for (const item of libraries.value.filter((l) => l.status === 'ready')) {
      const found = await api.count({ libraryId: item.libraryId, keyword, countOnly: true });
      matches.push({ item, total: found.total });
    }
    acrossResult.value = { keyword, matches };
  }
  const acrossResult = shallowRef<{
    keyword: string;
    matches: { item: Library; total: number }[];
  } | null>(null);
  async function showMatches(item: Library) {
    if (!acrossResult.value) return;
    const keyword = acrossResult.value.keyword;
    acrossResult.value = null;
    await select(item);
    term.value = keyword;
    await search();
  }
  async function edit(id: number) {
    if (!library.value || !result.value) return;
    const data = await api.detail({
      libraryId: library.value.libraryId,
      id,
      trash: trash.value,
      revision: result.value.revision
    });
    data.record = {
      ms: [],
      lc: [],
      spectra: [],
      chromatograms: [],
      checks: [],
      experiments: [],
      ...data.record
    };
    detail.value = { ...data, id };
    mode.value = '编辑化合物';
  }
  function stage(change: Change) {
    const creating = mode.value === '导入新库';
    const body = { ...change };
    if (!creating) {
      if (!library.value || !result.value) return;
      body.libraryId = library.value.libraryId;
      body.revision = detail.value?.revision || result.value.revision;
    }
    if (change.action === 'update') body.id = detail.value.id;
    pending.value = {
      id: crypto.randomUUID(),
      operation: creating ? 'create-import' : 'mutate',
      body: JSON.parse(JSON.stringify(body))
    };
  }
  function batch(action: string, label: string) {
    mode.value = label;
    stage({
      action,
      ids: selected.value,
      ...(action === 'assign' ? { categories: [category.value] } : {})
    });
  }
  function close() {
    pending.value = undefined;
    mode.value = '';
    detail.value = undefined;
    error.value = '';
  }
  async function backup() {
    if (!library.value) return;
    const data = await api.backup({ libraryId: library.value.libraryId });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${library.value.title}-${data.revision}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function restore(file?: File) {
    if (!file || !library.value || !result.value) return;
    if (file.size > 63 * 1024 * 1024) throw Error('备份超过 63 MB，请由维护人员恢复');
    const data = JSON.parse(await file.text());
    if (data.libraryId !== library.value.id || !Array.isArray(data.changes))
      throw Error('备份和当前库不匹配');
    mode.value = '恢复备份（覆盖当前工作区）';
    pending.value = {
      id: crypto.randomUUID(),
      operation: 'restore',
      body: {
        backup: data,
        confirmation: true,
        libraryId: library.value.libraryId,
        revision: result.value.revision
      }
    };
  }
  async function publish() {
    const command = pending.value;
    if (!command) return;
    const saved = await api.publish(command);
    const label = mode.value;
    close();
    notice.value = saved.duplicate ? '该批次已导入，未重复写入。' : `${label}已发布。`;
    await reload(saved.libraryId || command.body.libraryId);
  }
  async function publishSource() {
    if (!sourceDraft.value) return;
    const { id, body } = sourceDraft.value;
    const saved = await api.publishSource(id, body);
    sourceDraft.value = null;
    notice.value = `已发布数据源更新，变更 ${saved.changed} 条。`;
    await reload(library.value?.libraryId);
  }
  onMounted(() =>
    run(async () => {
      const params = route.query;
      if (!params.library) return reload();
      const [files, availableGroups] = await Promise.all([api.list(), api.groups()]);
      libraries.value = files.libraries;
      groups.value = availableGroups;
      library.value = files.libraries.find(
        (l) => l.libraryId === params.library && l.status === 'ready'
      );
      if (!library.value) return select(files.libraries.find((l) => l.status === 'ready'));
      trash.value = params.trash === '1';
      term.value = typeof params.q === 'string' ? params.q.slice(0, 200) : '';
      filters.value = {
        polarity:
          typeof params.polarity === 'string' && /^[0-3]$/.test(params.polarity)
            ? Number(params.polarity)
            : undefined,
        spectrumKind:
          params.kind === 'numeric' || params.kind === 'image' ? params.kind : undefined,
        categoryKey: typeof params.category === 'string' ? params.category : undefined
      };
      const page = Number(params.page);
      await search(Number.isSafeInteger(page) && page > 0 && page <= 1000000 ? page : 1);
    })
  );

  return {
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
  };
}
