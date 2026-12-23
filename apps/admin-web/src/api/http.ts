import { shallowRef } from 'vue';
export const account = shallowRef<{ username: string; role: string } | null>(null);
let generation = 0;
const headers = { 'X-Masspec-Client': 'web' };
export async function restoreSession() {
  const session = await call<{ user: typeof account.value }>('GET', '/session');
  account.value = session.user;
}
function denied(response: Response) {
  return response.status === 401 || response.type === 'opaqueredirect' ||
    (response.status === 403 && response.headers.get('X-Masspec-Session') === 'denied');
}
export async function downloadInstaller(id: string, progress: (percent: number) => void) {
  const current = generation;
  const response = await fetch(`/admin/releases/${encodeURIComponent(id)}/installer`, {
    method: 'POST',
    headers,
    redirect: 'manual'
  });
  if (current !== generation) throw Error('会话已切换');
  if (denied(response)) clear();
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw Error(failure?.error || `安装包服务异常 (${response.status})`);
  }
  if (!response.headers.get('Content-Type')?.startsWith('application/octet-stream')) {
    throw Error('服务未返回 MSI 文件');
  }
  const bytes = Number(response.headers.get('Content-Length'));
  const chunks: BlobPart[] = [];
  let size = 0;
  if (!response.body || !Number.isSafeInteger(bytes) || bytes <= 0) throw Error('安装包长度无效');
  const reader = response.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (current !== generation) {
      await reader.cancel();
      throw Error('会话已切换');
    }
    if (done) break;
    size += value.length;
    chunks.push(value);
    progress(Math.floor((size * 100) / bytes));
  }
  if (!size || size !== bytes) throw Error('安装包下载不完整');
  const url = URL.createObjectURL(new Blob(chunks, { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `MasspecLib2-${id}.msi`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return response.headers.get('X-Checksum-Sha256');
}
export async function call<T = any>(method: string, route: string, body?: unknown): Promise<T> {
  const current = generation;
  const response = await fetch(route, {
    method,
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/json',
      ...headers
    },
    body: JSON.stringify(body)
  });
  if (current !== generation) throw Error('会话已切换');
  if (denied(response) || (route === '/session' && response.status === 403)) {
    clear();
    throw Error('请重新登录');
  }
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error(`服务异常 (${response.status})`);
  const data = await response.json();
  if (current !== generation) throw Error('会话已切换');
  if (!response.ok) throw Error(data.error || '请求失败');
  return data;
}
export function clear() {
  generation++;
  account.value = null;
}
