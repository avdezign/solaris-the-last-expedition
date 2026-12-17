export type GameMode = 'main-menu' | 'space-flight' | 'lunar-eva' | 'solar-map';

export interface SavedBaseModule {
  id: string;
  planetId: string;
  moduleId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface SaveSlotData {
  schemaVersion: 'solaris-save-v1';
  slotId: string;
  savedAt: string;
  locationLabel: string;
  mode: 'space-flight' | 'lunar-eva';
  currentSectorBodyId?: string;
  shipPosition: [number, number, number];
  shipRotation: [number, number, number];
  shipFuel: number;
  shipHull: number;
  navTargetId: string;
  evaPosition: [number, number, number];
  evaYaw: number;
  suitOxygen: number;
  suitEnergy: number;
  suitIntegrity: number;
  inventory: Record<string, number>;
  collectedNodeIds: string[];
  discoveries: string[];
  completedMissions: string[];
  unlockedUpgrades?: string[];
  unlockedShips?: string[];
  activeShipId?: string;
  placedBases?: SavedBaseModule[];
  visitedPlanets?: string[];
}

interface DesktopSaveAPI {
  saveSlot: (slotId: string, json: string) => Promise<boolean>;
  loadSlot: (slotId: string) => Promise<string | null>;
  listSlots: () => Promise<string[]>;
}

const DB_NAME = 'solaris_expedition_db';
const STORE_NAME = 'saves';

function getDesktopAPI(): DesktopSaveAPI | null {
  const w = window as unknown as { solarisDesktop?: DesktopSaveAPI };
  return w.solarisDesktop ?? null;
}

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class SaveManager {
  public async save(slotId: string, data: SaveSlotData): Promise<boolean> {
    const json = JSON.stringify(data, null, 2);

    // 1. macOS Electron native filesystem save
    const desktop = getDesktopAPI();
    if (desktop) {
      return desktop.saveSlot(slotId, json);
    }

    // 2. Browser IndexedDB (with localStorage fallback for strict file://)
    const db = await openIDB();
    if (db) {
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(json, slotId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    }

    try {
      localStorage.setItem(`solaris_save_${slotId}`, json);
      return true;
    } catch {
      return false;
    }
  }

  public async load(slotId: string): Promise<SaveSlotData | null> {
    const desktop = getDesktopAPI();
    if (desktop) {
      const raw = await desktop.loadSlot(slotId);
      return raw ? this.parseSave(raw) : null;
    }

    const db = await openIDB();
    if (db) {
      const raw = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(slotId);
        req.onsuccess = () => resolve((req.result as string) ?? null);
        req.onerror = () => resolve(null);
      });
      if (raw) return this.parseSave(raw);
    }

    try {
      const raw = localStorage.getItem(`solaris_save_${slotId}`);
      return raw ? this.parseSave(raw) : null;
    } catch {
      return null;
    }
  }

  public async listSlots(): Promise<Record<string, SaveSlotData | null>> {
    const slots = ['autosave', 'slot-1', 'slot-2', 'slot-3'];
    const result: Record<string, SaveSlotData | null> = {};
    for (const id of slots) {
      result[id] = await this.load(id);
    }
    return result;
  }

  public exportToJsonFile(data: SaveSlotData): void {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solaris-${data.slotId}-${Date.now()}.solaris.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  public parseSave(raw: string): SaveSlotData | null {
    try {
      const parsed = JSON.parse(raw) as SaveSlotData;
      if (parsed && parsed.schemaVersion === 'solaris-save-v1') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }
}
