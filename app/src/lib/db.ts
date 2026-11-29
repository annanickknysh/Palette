/**
 * Простое хранилище на IndexedDB: квартиры, комнаты, карточки, палитры, настройки.
 * Без внешних зависимостей — чтобы приложение оставалось лёгким.
 */
import type { Finish, ItemType, Lab, Material, PaletteSystem, Role, Spectrum } from "@palette/core";

export interface Apartment {
  id: string;
  name: string;
  createdAt: string;
}

export interface Room {
  id: string;
  apartmentId: string;
  name: string;
}

export interface StoredCard {
  id: string;
  apartmentId: string;
  roomId?: string;
  title: string;
  measuredWhat: string;
  itemType: ItemType;
  material: Material;
  finish: Finish;
  lab: Lab;
  hex: string;
  lrv: number;
  illuminant: "D65" | "D50" | "unknown";
  observer: 2 | 10 | "unknown";
  device?: string;
  source?: "manual" | "device-import";
  spectrum?: Spectrum;
  note?: string;
  /** Цвет не измерен: «по HEX …», «по коду …», «подобран приложением». */
  origin?: string;
  photo?: string; // dataURL, текущая (возможно выровненная)
  photoOriginal?: string; // исходный снимок до выравнивания
  extraPhotos?: Array<{ photo: string; photoOriginal?: string }>; // остальные фото
  favorite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaletteRow {
  id: string;
  system: PaletteSystem;
  edition?: string;
  code: string;
  name?: string;
  lab: Lab;
  hex?: string;
  source?: string;
}

export interface RoomItem {
  id: string;
  roomId: string;
  role: Role;
  cardId: string;
  share: number;
}

const DB_NAME = "palette-apartment";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("apartments")) {
        db.createObjectStore("apartments", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("rooms")) {
        const s = db.createObjectStore("rooms", { keyPath: "id" });
        s.createIndex("apartmentId", "apartmentId");
      }
      if (!db.objectStoreNames.contains("cards")) {
        const s = db.createObjectStore("cards", { keyPath: "id" });
        s.createIndex("apartmentId", "apartmentId");
        s.createIndex("roomId", "roomId");
      }
      if (!db.objectStoreNames.contains("palette")) {
        const s = db.createObjectStore("palette", { keyPath: "id" });
        s.createIndex("system", "system");
      }
      if (!db.objectStoreNames.contains("roomItems")) {
        const s = db.createObjectStore("roomItems", { keyPath: "id" });
        s.createIndex("roomId", "roomId");
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const uid = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export async function getAll<T>(store: string): Promise<T[]> {
  return tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
}

export async function put<T extends { id: string }>(store: string, value: T): Promise<T> {
  await tx(store, "readwrite", (s) => s.put(value));
  return value;
}

export async function remove(store: string, id: string): Promise<void> {
  await tx(store, "readwrite", (s) => s.delete(id));
}

export async function byIndex<T>(store: string, index: string, value: string): Promise<T[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, "readonly");
    const req = t.objectStore(store).index(index).getAll(value);
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await tx<{ key: string; value: T } | undefined>("settings", "readonly", (s) =>
    s.get(key),
  );
  return row ? row.value : fallback;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await tx("settings", "readwrite", (s) => s.put({ key, value }));
}

export async function clearAll(): Promise<void> {
  for (const store of ["apartments", "rooms", "cards", "palette", "roomItems", "settings"]) {
    await tx(store, "readwrite", (s) => s.clear());
  }
}

export type StoreRows = Partial<Record<"apartments" | "rooms" | "cards" | "palette" | "roomItems", unknown[]>>;

const DATA_STORES = ["apartments", "rooms", "cards", "palette", "roomItems"] as const;

/** Пишет несколько разделов одной транзакцией: либо всё, либо ничего. */
async function write(data: StoreRows, clear: boolean): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction([...DATA_STORES], "readwrite");
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    try {
      for (const name of DATA_STORES) {
        const s = t.objectStore(name);
        if (clear) s.clear();
        for (const row of data[name] ?? []) s.put(row);
      }
    } catch (error) {
      t.abort();
      reject(error);
    }
  });
}

export const putAll = (data: StoreRows): Promise<void> => write(data, false);
export const replaceAll = (data: StoreRows): Promise<void> => write(data, true);
