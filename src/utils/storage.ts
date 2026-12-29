import type {
  AppPreferences,
  ArtworkItem,
  BrushSettings,
  CardSettings,
  CoupletSettings,
  CustomFontRecord,
  PaperSettings,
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

export function loadPersistedSettings(): Partial<PersistedSettings> | null {
  try {
    const rawV3 = localStorage.getItem(SETTINGS_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<PersistedSettings>;
      if (parsed.brush && parsed.brush.type === 'fude') {
        parsed.brush = { ...parsed.brush, type: 'zhongKai' };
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
