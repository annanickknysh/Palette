/**
 * Резервная копия: ZIP с JSON-файлами и папкой photos/.
 * Одинаковые фото лежат в архиве один раз (имя — хеш содержимого).
 */
import { createZip, readZip, type ZipFile } from "./zip.js";
import { colorKey } from "./csv.js";

type Row = { id: string; [key: string]: unknown };

export interface BackupData {
  apartments: Row[];
  rooms: Row[];
  cards: Row[];
  palette: Row[];
  roomItems: Row[];
}

const APP = "palette-apartment";
const PHOTO_FIELDS = ["photo", "photoOriginal"] as const;
const FILES: Record<keyof BackupData, string> = {
  apartments: "apartments.json",
  rooms: "rooms.json",
  cards: "cards.json",
  palette: "palettes.json",
  roomItems: "room-items.json",
};
const KEYS = Object.keys(FILES) as Array<keyof BackupData>;

/** Все места в карточке, где лежат фото: главное и дополнительные. */
const photoSlots = (card: Row): Array<Record<string, unknown>> => [
  card,
  ...(Array.isArray(card.extraPhotos) ? (card.extraPhotos as Array<Record<string, unknown>>) : []),
];

function fromDataUrl(url: string): { type: string; bytes: Uint8Array } {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!match) throw new Error("Фото в неожиданном формате");
  const binary = atob(match[2]!);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return { type: match[1]!, bytes };
}

function toDataUrl(name: string, bytes: Uint8Array): string {
  const ext = name.split(".").pop() ?? "jpg";
  const type = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

async function hash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildBackup(
  data: BackupData,
  meta: { appVersion: string; exportedAt: string },
): Promise<Uint8Array> {
  const photos = new Map<string, Uint8Array>();
  const cards: Row[] = [];
  for (const card of data.cards) {
    const copy: Row = { ...card };
    if (Array.isArray(card.extraPhotos)) copy.extraPhotos = card.extraPhotos.map((p) => ({ ...p }));
    for (const slot of photoSlots(copy)) for (const field of PHOTO_FIELDS) {
      const url = slot[field];
      if (typeof url !== "string" || !url) continue;
      const { type, bytes } = fromDataUrl(url);
      const ext = type === "image/jpeg" ? "jpg" : type.split("/")[1]!.replace(/[^a-z0-9]/gi, "");
      const name = `photos/${await hash(bytes)}.${ext}`;
      photos.set(name, bytes);
      slot[field] = name;
    }
    cards.push(copy);
  }

  const measurements = data.cards.map((c) => ({
    cardId: c.id,
    lab: c.lab,
    illuminant: c.illuminant,
    observer: c.observer,
    device: c.device,
    measuredAt: c.createdAt,
  }));

  const encoder = new TextEncoder();
  const json = (name: string, value: unknown): ZipFile => ({
    name,
    data: encoder.encode(JSON.stringify(value, null, 2)),
  });

  const counts = Object.fromEntries(KEYS.map((k) => [k, data[k].length]));
  return createZip([
    json("manifest.json", { app: APP, version: 2, ...meta, counts: { ...counts, photos: photos.size } }),
    ...KEYS.map((k) => json(FILES[k], k === "cards" ? cards : data[k])),
    json("measurements.json", measurements),
    ...Array.from(photos, ([name, bytes]) => ({ name, data: bytes })),
  ]);
}

function rows(value: unknown, what: string): Row[] {
  if (!Array.isArray(value) || value.some((r) => !r || typeof r.id !== "string")) {
    throw new Error(`В копии испорчен раздел «${what}»`);
  }
  return value as Row[];
}

/** Читает ZIP (v2) или старый JSON-файл (v1). Бросает ошибку, ничего не меняя. */
export async function parseBackup(bytes: Uint8Array): Promise<BackupData> {
  const decoder = new TextDecoder();
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (!isZip) {
    let old: Record<string, unknown> & { manifest?: { app?: string } };
    try {
      old = JSON.parse(decoder.decode(bytes));
    } catch {
      throw new Error("Это не резервная копия «Палитры»");
    }
    if (old?.manifest?.app !== APP) throw new Error("Это не резервная копия «Палитры»");
    return Object.fromEntries(KEYS.map((k) => [k, rows(old[k] ?? [], k)])) as unknown as BackupData;
  }

  const files = await readZip(bytes);
  const read = (name: string): any => {
    const file = files.get(name);
    if (!file) throw new Error(`В копии нет файла ${name}`);
    return JSON.parse(decoder.decode(file));
  };
  if (read("manifest.json").app !== APP) throw new Error("Это не резервная копия «Палитры»");

  const data = Object.fromEntries(
    KEYS.map((k) => [k, rows(read(FILES[k]), k)]),
  ) as unknown as BackupData;

  for (const card of data.cards) {
    for (const slot of photoSlots(card)) for (const field of PHOTO_FIELDS) {
      const name = slot[field];
      if (typeof name !== "string" || !name) continue;
      const file = files.get(name);
      if (!file) throw new Error(`В копии не хватает фото ${name}`);
      slot[field] = toDataUrl(name, file);
    }
  }
  return data;
}

export interface MergeResult {
  /** Только то, что нужно записать поверх текущих данных. */
  changes: BackupData;
  added: number;
  updated: number;
  keptBoth: number;
}

const stable = (row: Row): string =>
  JSON.stringify(Object.keys(row).sort().filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));

/**
 * Объединение: записи сопоставляются по id; из двух версий побеждает более
 * поздняя; если по датам решить нельзя, остаются обе.
 */
export function mergeBackup(
  current: BackupData,
  incoming: BackupData,
  newId: () => string,
): MergeResult {
  const result: MergeResult = {
    changes: { apartments: [], rooms: [], cards: [], palette: [], roomItems: [] },
    added: 0,
    updated: 0,
    keptBoth: 0,
  };
  const add = (key: keyof BackupData, row: Row): void => {
    result.changes[key].push(row);
    result.added += 1;
  };
  const lower = (v: unknown): string => String(v ?? "").trim().toLowerCase();

  const apartmentIds = new Map<string, string>();
  for (const row of incoming.apartments) {
    const found =
      current.apartments.find((a) => a.id === row.id) ??
      current.apartments.find((a) => lower(a.name) === lower(row.name));
    apartmentIds.set(row.id, found?.id ?? row.id);
    if (!found) add("apartments", row);
  }
  const apartment = (id: unknown): string => apartmentIds.get(String(id)) ?? String(id);

  const roomIds = new Map<string, string>();
  for (const row of incoming.rooms) {
    const apartmentId = apartment(row.apartmentId);
    const found =
      current.rooms.find((r) => r.id === row.id) ??
      current.rooms.find((r) => r.apartmentId === apartmentId && lower(r.name) === lower(row.name));
    roomIds.set(row.id, found?.id ?? row.id);
    if (!found) add("rooms", { ...row, apartmentId });
  }
  const room = (id: unknown): string | undefined =>
    id ? (roomIds.get(String(id)) ?? String(id)) : undefined;

  const cardIds = new Map<string, string>();
  for (const source of incoming.cards) {
    const row: Row = { ...source, apartmentId: apartment(source.apartmentId), roomId: room(source.roomId) };
    const found = current.cards.find((c) => c.id === row.id);
    cardIds.set(row.id, row.id);
    if (!found) {
      add("cards", row);
      continue;
    }
    if (stable(found) === stable(row)) continue;
    const mine = String(found.updatedAt ?? "");
    const theirs = String(row.updatedAt ?? "");
    if (mine && theirs && mine !== theirs) {
      if (theirs > mine) {
        result.changes.cards.push(row);
        result.updated += 1;
      }
      continue;
    }
    const id = newId();
    cardIds.set(row.id, id);
    result.changes.cards.push({ ...row, id, title: `${String(row.title)} (из копии)` });
    result.keptBoth += 1;
  }

  const colors = new Set(current.palette.map((p) => colorKey(p as unknown as { system: string; code: string })));
  const paletteIds = new Set(current.palette.map((p) => p.id));
  for (const row of incoming.palette) {
    const key = colorKey(row as unknown as { system: string; code: string });
    if (colors.has(key) || paletteIds.has(row.id)) continue;
    colors.add(key);
    add("palette", row);
  }

  const cardExists = new Set([...current.cards, ...result.changes.cards].map((c) => c.id));
  const itemKey = (i: Row): string => `${i.roomId}|${i.role}|${i.cardId}`;
  const items = new Set(current.roomItems.map(itemKey));
  const itemIds = new Set(current.roomItems.map((i) => i.id));
  for (const source of incoming.roomItems) {
    const cardId = cardIds.get(String(source.cardId)) ?? String(source.cardId);
    const row: Row = { ...source, roomId: room(source.roomId), cardId };
    if (itemIds.has(row.id) || items.has(itemKey(row)) || !cardExists.has(cardId)) continue;
    items.add(itemKey(row));
    add("roomItems", row);
  }

  return result;
}

/** Пора ли напомнить о копии: >7 дней или >20 изменений. */
export function needsBackup(state: {
  changes: number;
  since: string | null;
  now: number;
}): boolean {
  if (state.changes <= 0) return false;
  if (state.changes > 20) return true;
  return state.since !== null && state.now - Date.parse(state.since) > 7 * 86_400_000;
}
