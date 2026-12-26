import type { CustomFontRecord } from '../types';

export interface FontOption {
  id: string;
  name: string;
  cssFamily: string;
  category: 'kai' | 'calligraphy' | 'handwriting' | 'japanese' | 'standard' | 'local';
  license: string;
  sample: string;
}

export const OPEN_SOURCE_FONTS: FontOption[] = [
  {
    id: 'lxgw-wenkai',
    name: '霞鶩文楷 (手寫楷體)',
    cssFamily: '"LXGW WenKai TC"',
    category: 'kai',
    license: 'OFL 開源',
    sample: '永和九年，歲在癸丑',
  },
  {
    id: 'iansui',
    name: '芫荽體 (台灣教育楷)',
    cssFamily: '"Iansui"',
    category: 'kai',
    license: 'OFL 開源',
    sample: '清風徐來，水波不興',
  },
  {
    id: 'cwtex-kai',
    name: 'cwTeX 楷體 (經典標楷)',
    cssFamily: '"cwTeXKai"',
    category: 'kai',
    license: 'GPL / OFL 開源',
    sample: '道可道，非常道',
  },
  {
    id: 'ma-shan-zheng',
    name: '馬善政毛筆楷書',
    cssFamily: '"Ma Shan Zheng"',
    category: 'calligraphy',
    license: 'OFL 開源',
    sample: '江山如此多嬌',
  },
  {
    id: 'zhi-mang-xing',
    name: '鐘齊志莽行書',
    cssFamily: '"Zhi Mang Xing"',
    category: 'calligraphy',
    license: 'OFL 開源',
    sample: '行雲流水，氣韻生動',
  },
  {
    id: 'long-cang',
    name: '龍藏體 (毛筆行楷)',
    cssFamily: '"Long Cang"',
    category: 'calligraphy',
    license: 'OFL 開源',
    sample: '明月幾時有',
  },
  {
    id: 'liu-jian-mao-cao',
    name: '劉建毛草 (草書)',
    cssFamily: '"Liu Jian Mao Cao"',
    category: 'calligraphy',
    license: 'OFL 開源',
    sample: '大江東去浪淘盡',
  },
  {
    id: 'klee-one',
    name: 'Klee One (日文教科書手寫)',
    cssFamily: '"Klee One"',
    category: 'japanese',
    license: 'OFL 開源',
    sample: 'あいうえお・古池や',
  },
  {
    id: 'yuji-syuku',
    name: 'Yuji Syuku (日文毛筆書道)',
    cssFamily: '"Yuji Syuku"',
    category: 'japanese',
    license: 'OFL 開源',
    sample: '色は匂へど散りぬるを',
  },
  {
    id: 'zen-kurenaido',
    name: 'Zen Kurenaido (日文硬筆)',
    cssFamily: '"Zen Kurenaido"',
    category: 'handwriting',
    license: 'OFL 開源',
    sample: '静かな夜に筆をとる',
  },
  {
    id: 'noto-serif-tc',
    name: '思源宋體 Noto Serif TC',
    cssFamily: '"Noto Serif TC"',
    category: 'standard',
    license: 'OFL 開源',
    sample: '般若波羅蜜多心經',
  },
  {
    id: 'noto-sans-tc',
    name: '思源黑體 Noto Sans TC',
    cssFamily: '"Noto Sans TC"',
    category: 'standard',
    license: 'OFL 開源',
    sample: '橫平豎直，工整清晰',
  },
];

// Runtime registry for user-imported local font files and system fonts
const customFontRegistry = new Map<string, FontOption>();

export function syncCustomFontsRegistry(records: CustomFontRecord[]): void {
  customFontRegistry.clear();
  for (const r of records) {
    customFontRegistry.set(r.id, {
      id: r.id,
      name: r.name,
      cssFamily: r.cssFamily,
      category: 'local',
      license: r.source === 'file' ? '本機字體檔' : '系統字體',
      sample: '永和九年，歲在癸丑',
    });
  }
}

export async function registerCustomFontFace(record: CustomFontRecord): Promise<void> {
  if (record.source === 'file' && record.data && typeof FontFace !== 'undefined') {
    const cleanFamily = record.cssFamily.replace(/^["']|["']$/g, '');
    const face = new FontFace(cleanFamily, record.data.slice(0));
    const loaded = await face.load();
    document.fonts.add(loaded);
  }
  customFontRegistry.set(record.id, {
    id: record.id,
    name: record.name,
    cssFamily: record.cssFamily,
    category: 'local',
    license: record.source === 'file' ? '本機字體檔' : '系統字體',
    sample: '永和九年，歲在癸丑',
  });
}

export function getFontOptionById(id: string): FontOption | undefined {
  return customFontRegistry.get(id) ?? OPEN_SOURCE_FONTS.find((f) => f.id === id);
}

export function buildFontFamilyString(fontStackIds: string[]): string {
  const families = fontStackIds
    .map((id) => getFontOptionById(id)?.cssFamily)
    .filter((v): v is string => Boolean(v));

  if (families.length === 0) {
    return '"LXGW WenKai TC", "Iansui", "Noto Serif TC", serif';
  }
  return [...families, '"Noto Serif TC"', 'serif'].join(', ');
}
