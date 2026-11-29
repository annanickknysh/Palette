/** Глобальное состояние приложения (Svelte 5 runes). */
import {
  getAll,
  getSetting,
  put,
  remove,
  setSetting,
  uid,
  type Apartment,
  type PaletteRow,
  type Room,
  type RoomItem,
  type StoredCard,
} from "./db";
import type { BackupData } from "@palette/core";

/** Состояние резервной копии: для напоминания. */
export interface BackupState {
  lastBackupAt: string | null;
  /** С какого момента отсчитывать 7 дней. */
  since: string | null;
  changes: number;
}

export const store = $state({
  ready: false,
  apartments: [] as Apartment[],
  rooms: [] as Room[],
  cards: [] as StoredCard[],
  palette: [] as PaletteRow[],
  roomItems: [] as RoomItem[],
  currentApartmentId: "" as string,
  route: "" as string,
  backup: { lastBackupAt: null, since: null, changes: 0 } as BackupState,
});

/** Замена из проверки комнаты, которую открываем в «Примерить». */
export interface TryDraft {
  roomId: string;
  itemId: string;
  role: RoomItem["role"];
  lab: { L: number; a: number; b: number };
}

export const draft: { next: TryDraft | null } = { next: null };

export function parseRoute(): { name: string; id?: string; sub?: string } {
  const raw = (window.location.hash || "#/colors").replace(/^#\/?/, "");
  const [name, id, sub] = raw.split("/");
  return { name: name || "colors", id, sub };
}

export function go(path: string): void {
  window.location.hash = `#/${path}`;
}

export async function reload(): Promise<void> {
  const [apartments, rooms, cards, palette, roomItems] = await Promise.all([
    getAll<Apartment>("apartments"),
    getAll<Room>("rooms"),
    getAll<StoredCard>("cards"),
    getAll<PaletteRow>("palette"),
    getAll<RoomItem>("roomItems"),
  ]);
  store.apartments = apartments.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  store.rooms = rooms;
  store.cards = cards.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  store.palette = palette;
  store.roomItems = roomItems;

  if (!store.apartments.length) {
    const first: Apartment = { id: uid(), name: "Квартира", createdAt: new Date().toISOString() };
    await put("apartments", first);
    store.apartments = [first];
  }
  if (!store.apartments.some((a) => a.id === store.currentApartmentId)) {
    store.currentApartmentId = store.apartments[0]!.id;
  }
  const saved = await getSetting<BackupState | null>("backup", null);
  const oldest = cards.at(-1)?.createdAt ?? null;
  store.backup = saved ?? {
    lastBackupAt: null,
    since: oldest,
    changes: cards.length || palette.length ? 1 : 0,
  };
  store.ready = true;
}

export async function saveCard(card: StoredCard): Promise<void> {
  // $state-прокси нельзя записать в IndexedDB: structured clone его не берёт.
  // Двойная страховка: snapshot + JSON-клон, чтобы вложенные объекты тоже стали простыми.
  const plain = JSON.parse(JSON.stringify($state.snapshot(card))) as StoredCard;
  await put("cards", plain);
  // Перенесли в другую квартиру — убираем из комнат прежней.
  for (const item of roomItemsElsewhere(plain.id, plain.apartmentId)) {
    await remove("roomItems", item.id);
  }
  await markChanged();
  await reload();
}

/** Где карточка стоит в комнатах других квартир. */
export function roomItemsElsewhere(cardId: string, apartmentId: string): RoomItem[] {
  return store.roomItems.filter(
    (item) =>
      item.cardId === cardId &&
      store.rooms.find((room) => room.id === item.roomId)?.apartmentId !== apartmentId,
  );
}

export async function deleteCard(id: string): Promise<void> {
  await remove("cards", id);
  for (const item of store.roomItems.filter((i) => i.cardId === id)) {
    await remove("roomItems", item.id);
  }
  await markChanged();
  await reload();
}

export async function addApartment(name: string): Promise<Apartment> {
  const apartment: Apartment = { id: uid(), name, createdAt: new Date().toISOString() };
  await put("apartments", apartment);
  await markChanged();
  await reload();
  return apartment;
}

export async function addRoom(apartmentId: string, name: string): Promise<Room> {
  const room: Room = { id: uid(), apartmentId, name };
  await put("rooms", room);
  await markChanged();
  await reload();
  return room;
}

/** Несколько элементов за раз: одна перезагрузка и один счётчик изменений. */
export async function addRoomItems(items: Omit<RoomItem, "id">[]): Promise<void> {
  for (const item of items) await put("roomItems", { ...item, id: uid() });
  await markChanged(items.length);
  await reload();
}

export async function setRole(id: string, role: RoomItem["role"]): Promise<void> {
  const item = store.roomItems.find((i) => i.id === id);
  if (!item) return;
  await put("roomItems", { ...$state.snapshot(item), role });
  await markChanged();
  await reload();
}

export async function deleteRoomItem(id: string): Promise<void> {
  await remove("roomItems", id);
  await markChanged();
  await reload();
}

export async function setShare(id: string, share: number): Promise<void> {
  const item = store.roomItems.find((i) => i.id === id);
  if (!item) return;
  await put("roomItems", { ...$state.snapshot(item), share });
  await markChanged();
  await reload();
}

export async function markChanged(count = 1): Promise<void> {
  if (count <= 0) return;
  const current = $state.snapshot(store.backup);
  const next: BackupState = {
    ...current,
    since: current.since ?? current.lastBackupAt ?? new Date().toISOString(),
    changes: current.changes + count,
  };
  store.backup = next;
  await setSetting("backup", next);
}

/** at = null — данные только что восстановлены из копии, напоминать не о чем. */
export async function markBackedUp(at: string | null): Promise<void> {
  const next: BackupState = {
    lastBackupAt: at ?? store.backup.lastBackupAt,
    since: at,
    changes: 0,
  };
  store.backup = next;
  await setSetting("backup", next);
}

/** Все данные прямо из базы — для резервной копии. */
export async function readAll(): Promise<BackupData> {
  const [apartments, rooms, cards, palette, roomItems] = await Promise.all(
    ["apartments", "rooms", "cards", "palette", "roomItems"].map((name) => getAll<{ id: string }>(name)),
  );
  return { apartments, rooms, cards, palette, roomItems } as BackupData;
}

export function roomsOf(apartmentId: string): Room[] {
  return store.rooms.filter((r) => r.apartmentId === apartmentId);
}

export function cardsOf(apartmentId: string): StoredCard[] {
  return store.cards.filter((c) => c.apartmentId === apartmentId);
}

export function cardById(id: string): StoredCard | undefined {
  return store.cards.find((c) => c.id === id);
}
