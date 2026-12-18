import { computed, ref, type Ref } from 'vue';
import { displayTime } from './release';
export function useReleaseFilter(
  state: Ref<any>,
  tab: Ref<string>,
  tenantName: (id: string) => string
) {
  const releaseQuery = ref(''),
    releaseCustomer = ref(''),
    releaseStatus = ref('');
  const activeReleases = computed(() =>
    state.value.releases.filter((r: any) => r.state !== 'deleted')
  );
  const deletedReleases = computed(() =>
    state.value.releases.filter((r: any) => r.state === 'deleted')
  );
  const filteredReleases = computed(() =>
    activeReleases.value.filter(
      (r: any) =>
        (!releaseCustomer.value || r.tenantId === releaseCustomer.value) &&
        (!releaseStatus.value || r.state === releaseStatus.value) &&
        (!releaseQuery.value.trim() ||
          [
            r.title,
            r.version,
            r.deliveryAt || '',
            displayTime(r),
            tenantName(r.tenantId),
            ...(r.sources || []).map((x: any) => x.displayName)
          ]
            .join(' ')
            .toLowerCase()
            .includes(releaseQuery.value.trim().toLowerCase()))
    )
  );
  const releaseStats = computed(() => [
    { label: '全部交付', value: activeReleases.value.length, state: '' },
    {
      label: '内容已就绪',
      value: activeReleases.value.filter((r: any) => r.state === 'published').length,
      state: 'published'
    },
    {
      label: '待生成安装包',
      value: activeReleases.value.filter((r: any) => r.state === 'draft').length,
      state: 'draft'
    },
    { label: '回收站', value: deletedReleases.value.length, state: 'deleted' }
  ]);
  function selectStat(status: string): void {
    tab.value = status === 'deleted' ? 'trash' : 'releases';
    releaseStatus.value = status === 'deleted' ? '' : status;
  }
  return {
    releaseQuery,
    releaseCustomer,
    releaseStatus,
    deletedReleases,
    filteredReleases,
    releaseStats,
    selectStat
  };
}
