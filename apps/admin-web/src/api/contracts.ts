export interface Account {
  id: string;
  username: string;
  tenantId: string;
  disabled?: boolean;
  role: string;
}
export interface DeliveryState {
  tenants: { id: string; name: string }[];
  users: Account[];
  offlineCredentials: Account[];
  events: { id: string; at: string; actor: string; action: string; target: unknown }[];
  jobs: {
    id: string;
    createdAt: string;
    state: 'building' | 'failed' | 'ready';
    count: number;
    error: string;
  }[];
  releases: {
    id: string;
    title: string;
    version: string;
    total: number;
    state: string;
    access?: { mode: string };
  }[];
}
export interface Library {
  id: string;
  libraryId: string;
  title: string;
  status: string;
  adapter: string;
  readOnly: boolean;
  total: number;
  trashed: number;
  issue?: string;
}
export interface Compound {
  id: number;
  main_name: string;
  name_zh?: string;
  name_en?: string;
  formula?: string;
  cas?: string;
}
export interface SearchResult {
  rows: Compound[];
  total: number;
  page: number;
  revision: string;
  categories: { category_code: string; category_name: string }[];
}
export type Criteria = {
  libraryId: string;
  keyword?: string;
  page?: number;
  trash?: boolean;
  countOnly?: boolean;
};
export interface Change {
  action?: string;
  libraryId?: string;
  id?: number | string;
  record?: { compound: Partial<Compound> };
  records?: { compound: Partial<Compound> }[];
  ids?: number[];
  categories?: string[];
  title?: string;
  revision?: string;
  backup?: { createdAt: string; changes: unknown[] };
  confirmation?: boolean;
}
export type Publication = {
  id: string;
  operation: 'create-import' | 'mutate' | 'restore';
  body: Change;
};
