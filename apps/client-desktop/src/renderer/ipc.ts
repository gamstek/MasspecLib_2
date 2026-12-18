import { toRaw } from 'vue'

declare global {
  interface Window {
    customer: {
      invoke(channel: string, ...args: unknown[]): Promise<any>
      send(channel: string): void
      subscribe(listener: (event: unknown, state: any) => void): () => void
    }
  }
}

function unwrap(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value
  const raw = toRaw(value)
  if (Array.isArray(raw)) return raw.map(unwrap)
  if (Object.getPrototypeOf(raw) === Object.prototype)
    return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, unwrap(item)]))
  return raw
}
export function invokeIPC(channel: string, ...args: unknown[]) {
  return window.customer.invoke(channel, ...args.map(unwrap))
}
