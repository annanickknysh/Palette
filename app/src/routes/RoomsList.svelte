<script lang="ts">
  import { addApartment, addRoom, go, roomsOf, store } from "../lib/state.svelte";

  let newApartment = $state("");
  let newRoom = $state("");

  async function createApartment(): Promise<void> {
    if (!newApartment.trim()) return;
    await addApartment(newApartment.trim());
    newApartment = "";
  }

  async function createRoom(): Promise<void> {
    if (!newRoom.trim()) return;
    await addRoom(store.currentApartmentId, newRoom.trim());
    newRoom = "";
  }

  const rooms = $derived(roomsOf(store.currentApartmentId));
  const cardsIn = (roomId: string): number =>
    store.cards.filter((c) => c.roomId === roomId).length;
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

  <div class="row" style="margin-bottom:20px">
    <input bind:value={newApartment} placeholder="Новая квартира: Дача" />
    <button class="ghost" style="flex:0 0 auto" onclick={createApartment}>Добавить</button>
  </div>

  {#if rooms.length === 0}
    <div class="empty">Комнат пока нет. Добавьте первую — например «Гостиная».</div>
  {/if}

  {#each rooms as room (room.id)}
    <button
      class="card"
      style="display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;cursor:pointer"
      onclick={() => go(`room/${room.id}`)}
    >
      <span style="font-weight:600">{room.name}</span>
      <span class="muted">{cardsIn(room.id)} цветов ›</span>
    </button>
  {/each}

  <div class="row" style="margin-top:16px">
    <input bind:value={newRoom} placeholder="Новая комната: Спальня" />
    <button class="ghost" style="flex:0 0 auto" onclick={createRoom}>Добавить</button>
  </div>
</div>
