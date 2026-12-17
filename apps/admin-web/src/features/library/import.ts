import * as xlsx from 'xlsx';

const text = (value: unknown) => String(value ?? '').trim();
function number(value: unknown, field: string, positive = false) {
  const n = Number(value);
  if (!text(value) || !Number.isFinite(n) || (positive && n <= 0)) throw Error(`${field} 数值无效`);
  return n;
}
function readPolarity(value: unknown, id: string) {
  if (!text(value)) return null;
  if (['1', '+', '正', '正离子', 'positive'].includes(text(value).toLowerCase())) return 1;
  if (['0', '-', '负', '负离子', 'negative'].includes(text(value).toLowerCase())) return 0;
  throw Error(`谱图 ${id} 极性无效`);
}
type Method = {
  id: string;
  polarity: number | null;
  instrument_model: string;
  q1?: number;
  q3?: number;
  ce?: number;
};
type Spectrum = {
  id: string;
  peaks: { mz: number; intensity: number }[];
  peak_count?: number;
  collision_energy?: { value: number; unit: string };
  [key: string]: unknown;
};
export interface ImportRow {
  compound: { main_name: string; cas: string };
  ms: Method[];
  spectra: Spectrum[];
}
export function parseWorkbook(buffer: ArrayBuffer) {
  const book = xlsx.read(buffer, { type: 'array' });
  const sheet = (name: string) =>
    xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[name], { raw: true });
  const spectra = new Map<string, Spectrum>(),
    compounds = new Map<string, ImportRow>();
  if (!book.Sheets['谱图信息'] || !book.Sheets['峰列表'])
    throw Error('请使用包含谱图信息和峰列表的导入模板');
  for (const row of sheet('谱图信息')) {
    const id = text(row['谱图编号*']),
      name = text(row.化合物名称),
      cas = text(row.CAS号);
    if (!id || spectra.has(id)) throw Error(`谱图编号缺失或重复：${id}`);
    if (!name) throw Error(`谱图 ${id} 缺少化合物名称`);
    const key = JSON.stringify([name, cas]);
    if (!compounds.has(key))
      compounds.set(key, { compound: { main_name: name, cas }, ms: [], spectra: [] });
    const record = compounds.get(key)!;
    const method: Method = {
      id: `ms:${id}`,
      polarity: readPolarity(row.极性, id),
      instrument_model: text(row.质谱型号)
    };
    for (const [column, field] of [
      ['Q1', 'q1'],
      ['Q3', 'q3'],
      ['碰撞能量', 'ce']
    ] as const) {
      if (text(row[column])) method[field] = number(row[column], `${id} ${column}`, field !== 'ce');
    }
    const spectrum: Spectrum = {
      id: `import:${id}`,
      kind: 'numeric',
      spectrum_type: text(row.谱图类型) || 'MS2',
      precursor_mz: text(row['前体m/z'])
        ? number(row['前体m/z'], `${id} 前体m/z`, true)
        : method.q1,
      precursor_type: text(row.前体类型),
      polarity: method.polarity,
      instrument_type: text(row.仪器类型),
      instrument_name: text(row.仪器名称),
      ionization: text(row.离子化方式),
      source: text(row.谱图来源),
      notes: text(row.备注),
      methodIds: [method.id],
      peaks: []
    };
    if (method.ce !== undefined) spectrum.collision_energy = { value: method.ce, unit: 'eV' };
    spectra.set(id, spectrum);
    record.ms.push(method);
    record.spectra.push(spectrum);
  }
  for (const row of sheet('峰列表')) {
    const id = text(row['谱图编号*']),
      spectrum = spectra.get(id);
    if (!spectrum) throw Error(`峰列表引用了未知谱图：${id}`);
    const intensity = number(row['相对强度*'], `${id} 相对强度`);
    if (intensity < 0) throw Error(`谱图 ${id} 相对强度不能为负`);
    spectrum.peaks.push({ mz: number(row['m/z*'], `${id} m/z`, true), intensity });
  }
  if (!spectra.size) throw Error('模板中没有谱图');
  for (const [id, spectrum] of spectra) {
    if (!spectrum.peaks.length) throw Error(`谱图 ${id} 没有峰`);
    spectrum.peaks.sort((a, b) => a.mz - b.mz);
    spectrum.peak_count = spectrum.peaks.length;
  }
  return [...compounds.values()];
}
