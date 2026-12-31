import type {
  AppPreferences,
  ArtworkItem,
  BrushSettings,
  CardSettings,
  CardStyle,
  CoupletSettings,
  CustomFontRecord,
  PaperSettings,
  TraceBlock,
  TraceSettings,
  WorkspaceMode,
} from '../types';

const DB_NAME = 'trace-ink-db';
const DB_VERSION = 2;
const STORE_ARTWORKS = 'artworks';
const STORE_FONTS = 'custom_fonts';
const STORE_ASSETS = 'custom_assets';
const CUSTOM_BG_KEY = 'custom-bg-image';
const SETTINGS_KEY = 'trace-ink-settings-v3';

export interface PersistedSettings {
  brush: BrushSettings;
  paper: PaperSettings;
  trace: TraceSettings;
  prefs: AppPreferences;
  couplet?: CoupletSettings;
  card?: CardSettings;
  workspaceMode?: WorkspaceMode;
}

function sanitizeTraceBlocks(raw: unknown): TraceBlock[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const validRoles = new Set(['title', 'body', 'signature', 'custom']);
  const validAligns = new Set(['left', 'center', 'right']);
  const validDirs = new Set(['horizontal', 'vertical']);
  const validScopes = new Set(['all', 'practice', 'card-front', 'card-back']);

  const cleaned: TraceBlock[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    if (typeof b.id !== 'string' || !b.id) continue;
    cleaned.push({
      id: b.id,
      role: validRoles.has(String(b.role))
        ? (b.role as TraceBlock['role'])
        : 'custom',
      label: typeof b.label === 'string' && b.label.trim() ? b.label : '文字區塊',
      text: typeof b.text === 'string' ? b.text : '',
      fontId: typeof b.fontId === 'string' ? b.fontId : '',
      fontSize:
        typeof b.fontSize === 'number' && Number.isFinite(b.fontSize)
          ? Math.min(200, Math.max(10, b.fontSize))
          : 36,
      x:
        typeof b.x === 'number' && Number.isFinite(b.x)
          ? Math.min(0.98, Math.max(0.02, b.x))
          : 0.5,
      y:
        typeof b.y === 'number' && Number.isFinite(b.y)
          ? Math.min(0.98, Math.max(0.02, b.y))
          : 0.5,
      direction: validDirs.has(String(b.direction))
        ? (b.direction as TraceBlock['direction'])
        : 'horizontal',
      align: validAligns.has(String(b.align))
        ? (b.align as TraceBlock['align'])
        : 'center',
      letterSpacing:
        typeof b.letterSpacing === 'number' && Number.isFinite(b.letterSpacing)
          ? b.letterSpacing
          : 0.1,
      lineHeight:
        typeof b.lineHeight === 'number' && Number.isFinite(b.lineHeight)
          ? b.lineHeight
          : 1.4,
      opacity:
        typeof b.opacity === 'number' && Number.isFinite(b.opacity)
          ? Math.min(1, Math.max(0.05, b.opacity))
          : undefined,
      color: typeof b.color === 'string' && b.color ? b.color : undefined,
      visible: typeof b.visible === 'boolean' ? b.visible : true,
      locked: typeof b.locked === 'boolean' ? b.locked : false,
      autoFitToGrid:
        typeof b.autoFitToGrid === 'boolean' ? b.autoFitToGrid : false,
      scope: validScopes.has(String(b.scope))
        ? (b.scope as TraceBlock['scope'])
        : 'practice',
    });
  }
  return cleaned;
}

const VALID_CARD_STYLES = new Set<CardStyle>([
  'classic',
  'christmas',
  'birthdayCake',
  'washiPastel',
  'washiBotanical',
  'washiStarryGold',
  'botanicalWreath',
  'starryNight',
  'sakuraDrift',
  'galleryMatte',
]);

function sanitizeCardSettings(
  raw: Partial<CardSettings> | undefined
): CardSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const styleCandidate = typeof raw.style === 'string' ? (raw.style as CardStyle) : undefined;
  return {
    ...(raw as CardSettings),
    style:
      styleCandidate && VALID_CARD_STYLES.has(styleCandidate)
        ? styleCandidate
        : 'classic',
    styleOnBack: typeof raw.styleOnBack === 'boolean' ? raw.styleOnBack : true,
  };
}

export function loadPersistedSettings(): Partial<PersistedSettings> | null {
  try {
    const rawV3 = localStorage.getItem(SETTINGS_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<PersistedSettings>;
      if (parsed.brush && parsed.brush.type === 'fude') {
        parsed.brush = { ...parsed.brush, type: 'zhongKai' };
      }
      if (parsed.trace) {
        parsed.trace = {
          ...parsed.trace,
          autoFitGrid: parsed.trace.autoFitGrid ?? true,
          showBlocks: parsed.trace.showBlocks ?? true,
          blocks: sanitizeTraceBlocks(parsed.trace.blocks) ?? [],
        };
      }
      if (parsed.card) {
        parsed.card = sanitizeCardSettings(parsed.card);
      }
      return parsed;
    }
    const rawLegacy =
      localStorage.getItem('trace-ink-settings-v2') ||
      localStorage.getItem('trace-ink-settings-v1');
    if (!rawLegacy) return null;
    const parsed = JSON.parse(rawLegacy) as Partial<PersistedSettings>;
    // Calibrate legacy oversized brush defaults when migrating from v1/v2
    if (parsed.brush) {
      const legacyDefaultSizes: Record<string, [number, number]> = {
        fude: [22, 10],
        jianhao: [16, 8],
        fountain: [6.5, 3.5],
        flatPen: [12, 7],
        brushPen: [10, 5.5],
        gelPen: [3.8, 2.5],
        ballpoint: [2.8, 2.0],
        pencil: [5.5, 3.5],
        chalk: [14, 8],
        marker: [18, 10],
        watercolor: [26, 14],
      };
      const pair = legacyDefaultSizes[parsed.brush.type];
      if (pair && parsed.brush.size === pair[0]) {
        parsed.brush = { ...parsed.brush, size: pair[1] };
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedSettings(settings: PersistedSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ARTWORKS)) {
        const store = db.createObjectStore(STORE_ARTWORKS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FONTS)) {
        db.createObjectStore(STORE_FONTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveArtwork(item: ArtworkItem): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORKS, 'readwrite');
    tx.objectStore(STORE_ARTWORKS).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listArtworks(): Promise<ArtworkItem[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORKS, 'readonly');
    const req = tx.objectStore(STORE_ARTWORKS).getAll();
    req.onsuccess = () => {
      const items = (req.result as ArtworkItem[]).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteArtwork(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORKS, 'readwrite');
    tx.objectStore(STORE_ARTWORKS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCustomFont(record: CustomFontRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FONTS, 'readwrite');
    tx.objectStore(STORE_FONTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listCustomFonts(): Promise<CustomFontRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FONTS, 'readonly');
    const req = tx.objectStore(STORE_FONTS).getAll();
    req.onsuccess = () => {
      const items = (req.result as CustomFontRecord[]).sort(
        (a, b) => b.createdAt - a.createdAt
      );
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCustomFont(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FONTS, 'readwrite');
    tx.objectStore(STORE_FONTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCustomBgImage(dataUrl: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put({ key: CUSTOM_BG_KEY, dataUrl });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCustomBgImage(): Promise<string | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const req = tx.objectStore(STORE_ASSETS).get(CUSTOM_BG_KEY);
    req.onsuccess = () => {
      const res = req.result as { key: string; dataUrl?: string } | undefined;
      resolve(res?.dataUrl ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearCustomBgImage(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete(CUSTOM_BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
