export function displayTime(r: any): string {
  const value = r.deliveryAt || r.createdAt;
  return value ? new Date(value).toLocaleString() : '未记录';
}
