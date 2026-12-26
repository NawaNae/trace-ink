import type {
  AppPreferences,
  ArtworkItem,
  BrushSettings,
  PaperSettings,
  TraceSettings,
} from '../types';

const DB_NAME = 'trace-ink-db';
const DB_VERSION = 1;
const STORE_ARTWORKS = 'artworks';
const SETTINGS_KEY = 'trace-ink-settings-v2';

export interface PersistedSettings {
  brush: BrushSettings;
  paper: PaperSettings;
  trace: TraceSettings;
  prefs: AppPreferences;
}

export function loadPersistedSettings(): Partial<PersistedSettings> | null {
  try {
    const raw =
      localStorage.getItem(SETTINGS_KEY) ||
      localStorage.getItem('trace-ink-settings-v1');
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedSettings>;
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
