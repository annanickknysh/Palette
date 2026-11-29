<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { addApartment, addRoom, cardById, go, roomsOf, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { plural } from "../lib/format";

  let newApartment = $state("");
  let newRoom = $state("");

  async function createApartment(): Promise<void> {
    if (!newApartment.trim()) return;
    store.currentApartmentId = (await addApartment(newApartment.trim())).id;
    toast("Квартира добавлена");
    newApartment = "";
  }

  async function createRoom(): Promise<void> {
    if (!newRoom.trim()) return;
    await addRoom(store.currentApartmentId, newRoom.trim());
    toast("Комната добавлена");
    newRoom = "";
  }

  const rooms = $derived(roomsOf(store.currentApartmentId));
  const cardsIn = (roomId: string): number =>
    store.cards.filter((c) => c.roomId === roomId).length;
  const itemsOf = (roomId: string) => store.roomItems.filter((i) => i.roomId === roomId);
</script>

<div class="screen">
  <div class="topbar">
    <h1>Комнаты</h1>
  </div>

  <div class="field">
    <label for="apartment">Квартира</label>
    <select id="apartment" bind:value={store.currentApartmentId}>
      {#each store.apartments as apartment (apartment.id)}
        <option value={apartment.id}>{apartment.name}</option>
      {/each}
    </select>
  </div>

  {#if rooms.length === 0}
    <div class="empty">Комнат пока нет. Добавьте первую — например «Гостиная».</div>
  {/if}

  {#each rooms as room (room.id)}
    <button class="list-button" onclick={() => go(`room/${room.id}`)}>
      <span>
        <strong>{room.name}</strong>
        <span class="muted">{plural(cardsIn(room.id), "цвет", "цвета", "цветов")} <Icon name="next" size={14} /></span>
      </span>
      <span class="ministripe">
        {#each itemsOf(room.id) as item (item.id)}
          <i style={`flex-grow:${item.share};background:${cardById(item.cardId)?.hex ?? "#ccc"}`}></i>
        {/each}
      </span>
    </button>
  {/each}

  <div class="card">
    <div class="field">
      <label for="newroom">Новая комната</label>
      <div class="inline">
        <input id="newroom" bind:value={newRoom} placeholder="Спальня" autocomplete="off" />
        <button class="btn" onclick={createRoom}>Добавить</button>
      </div>
    </div>
  </div>

  <details>
    <summary>Добавить квартиру или дачу</summary>
    <div class="stack">
      <div class="inline">
        <input bind:value={newApartment} placeholder="Дача" aria-label="Название квартиры" autocomplete="off" />
        <button class="btn" onclick={createApartment}>Добавить</button>
      </div>
    </div>
  </details>
</div>
