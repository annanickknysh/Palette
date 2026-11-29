/** Глобальное состояние приложения (Svelte 5 runes). */
import {
  getAll,
  put,
  remove,
  uid,
  type Apartment,
  type PaletteRow,
  type Room,
  type RoomItem,
  type StoredCard,
} from "./db";

export const store = $state({
  ready: false,
  apartments: [] as Apartment[],
  rooms: [] as Room[],
  cards: [] as StoredCard[],
  palette: [] as PaletteRow[],
  roomItems: [] as RoomItem[],
  currentApartmentId: "" as string,
  route: "" as string,
});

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
  store.ready = true;
}

export async function saveCard(card: StoredCard): Promise<void> {
  // $state-прокси нельзя записать в IndexedDB: structured clone его не берёт.
  // Двойная страховка: snapshot + JSON-клон, чтобы вложенные объекты тоже стали простыми.
  const plain = JSON.parse(JSON.stringify($state.snapshot(card))) as StoredCard;
  await put("cards", plain);
  await reload();
}

export async function deleteCard(id: string): Promise<void> {
  await remove("cards", id);
  for (const item of store.roomItems.filter((i) => i.cardId === id)) {
    await remove("roomItems", item.id);
  }
  await reload();
}

export async function addApartment(name: string): Promise<void> {
  await put("apartments", { id: uid(), name, createdAt: new Date().toISOString() });
  await reload();
}

export async function addRoom(apartmentId: string, name: string): Promise<Room> {
  const room: Room = { id: uid(), apartmentId, name };
  await put("rooms", room);
  await reload();
  return room;
}

export async function addRoomItem(item: Omit<RoomItem, "id">): Promise<void> {
  await put("roomItems", { ...item, id: uid() });
  await reload();
}

export async function deleteRoomItem(id: string): Promise<void> {
  await remove("roomItems", id);
  await reload();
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
