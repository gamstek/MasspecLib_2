export const companyDeliveryEndpoint = 'https://files.gamstek.info/masspeclib2'

export function normalizeDeliveryEndpoint(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/.test(url.pathname)) {
    throw new Error('请输入 HTTPS 查询服务地址，例如 https://files.gamstek.info/masspeclib2')
  }
  return url.origin + url.pathname.replace(/\/$/, '')
}

export function deliveryRequestUrl(endpoint, route) {
  if (!route.startsWith('/') || route.startsWith('//') || route.includes('\\')) throw new Error('请求地址无效')
  const base = new URL(normalizeDeliveryEndpoint(endpoint) + '/')
  const url = new URL(route.slice(1), base)
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || url.hash) throw new Error('请求地址无效')
  return url
}
