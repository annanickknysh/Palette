<script lang="ts">
  import { addApartment, addRoom, go, roomsOf, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";

  let newApartment = $state("");
  let newRoom = $state("");
  let apartmentOpen = $state(false);

  async function createApartment(): Promise<void> {
    if (!newApartment.trim()) return;
    await addApartment(newApartment.trim());
    toast("Квартира добавлена");
    newApartment = "";
    apartmentOpen = false;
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

  <button class="link" style="margin-bottom:18px" onclick={() => (apartmentOpen = !apartmentOpen)}>
    {apartmentOpen ? "Свернуть" : "Добавить квартиру — например «Дача»"}
  </button>

  {#if apartmentOpen}
    <div class="row" style="margin-bottom:20px">
      <input bind:value={newApartment} placeholder="Название квартиры" autocomplete="off" />
      <button class="ghost" style="flex:0 0 auto" onclick={createApartment}>Добавить</button>
    </div>
  {/if}

  {#if rooms.length === 0}
    <div class="empty">
      Комнат пока нет. Добавьте первую — например «Гостиная».<br />
      Цвета можно хранить и без комнаты, но с комнатами удобнее проверять сочетания.
    </div>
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

  <div class="card" style="margin-top:16px">
    <div class="card-title">Новая комната</div>
    <div class="row">
      <input bind:value={newRoom} placeholder="Спальня" autocomplete="off" />
      <button class="ghost" style="flex:0 0 auto" onclick={createRoom}>Добавить</button>
    </div>
  </div>
</div>
