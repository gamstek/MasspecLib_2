import { call } from './http';
import type { Library, Criteria, SearchResult, Publication } from './contracts';
export const librariesApi = {
  groups: () => call<{ id: number; class_name: string }[]>('GET', '/admin/groups'),
  addGroup: (body: { action: 'add'; name: string; libraryId: string; ids: number[] }) =>
    call<{ count: number }>('POST', '/admin/groups', body),
  count: (body: Criteria) => call<{ total: number }>('POST', '/admin/candidates', body),
  backup: (body: { libraryId: string }) => call('POST', '/admin/file-sources/backup', body),
  publishSource: (id: string, body: object) =>
    call('POST', `/admin/publication/${id}`, {
      method: 'POST',
      route: '/admin/source-updates/publish',
      body
    }),
  list: () => call<{ libraries: Library[] }>('GET', '/admin/file-sources'),
  search: (criteria: Criteria) =>
    call<SearchResult>('POST', '/admin/file-sources/records', criteria),
  detail: (criteria: Criteria & { id: number; revision?: string }) =>
    call('POST', '/admin/file-sources/record', { ...criteria, includePeaks: true }),
  publish: ({ id, operation, body }: Publication) =>
    call('POST', `/admin/publication/${id}`, {
      method: 'POST',
      route: `/admin/file-sources/${operation}`,
      body
    })
};
