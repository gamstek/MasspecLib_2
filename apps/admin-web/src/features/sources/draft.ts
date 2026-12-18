import { shallowRef } from 'vue';
export interface SourceChange {
  batchId: string;
  selected: string[];
  taskId: string;
  revision: string;
}
export const sourceDraft = shallowRef<{ id: string; body: SourceChange } | null>(null);
export function pickSource() {
  return new Promise<{ cancelled: true } | { cancelled: false; filename: string; content: string }>(
    (resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.mgf,.msp,.json';
      input.oncancel = () => resolve({ cancelled: true });
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return resolve({ cancelled: true });
        if (!file.size || file.size > 64 * 1024 * 1024)
          return reject(Error('文件为空或超过 64 MB'));
        const reader = new FileReader();
        reader.onerror = () => reject(Error('无法读取文件'));
        reader.onload = () =>
          resolve({
            cancelled: false,
            filename: file.name,
            content: String(reader.result).split(',')[1]
          });
        reader.readAsDataURL(file);
      };
      input.click();
    }
  );
}
