<script lang="ts">
  import ColorPhoto from "../components/ColorPhoto.svelte";
  import Icon from "../components/Icon.svelte";
  import { needsBackup, temperatureOf, type Temperature } from "@palette/core";
  import { cardsOf, go, roomsOf, store } from "../lib/state.svelte";

  let q = $state("");
  let roomFilter = $state("");
  let temperature = $state<Temperature | "">("");

  const TEMPERATURES: Array<[Temperature | "", string]> = [
    ["", "Все"],
    ["warm", "Тёплые"],
    ["cool", "Холодные"],
    ["neutral", "Нейтр."],
  ];

  const rooms = $derived(roomsOf(store.currentApartmentId));
  const all = $derived(cardsOf(store.currentApartmentId));

  const list = $derived(
    all.filter((card) => {
      const text = `${card.title} ${card.measuredWhat}`.toLowerCase();
      if (q && !text.includes(q.toLowerCase())) return false;
      if (roomFilter && card.roomId !== roomFilter) return false;
      if (temperature && temperatureOf(card.lab) !== temperature) return false;
      return true;
    }),
  );

  const remind = $derived(
    needsBackup({ changes: store.backup.changes, since: store.backup.since, now: Date.now() }),
  );

  const roomName = (id?: string): string =>
    rooms.find((r) => r.id === id)?.name ?? "Без комнаты";
</script>

<div class="screen with-action">
  <div class="topbar">
    <h1>Мои цвета</h1>
    {#if store.apartments.length > 1}
      <select
        bind:value={store.currentApartmentId}
        onchange={() => (roomFilter = "")}
        aria-label="Квартира"
      >
        {#each store.apartments as apartment (apartment.id)}
          <option value={apartment.id}>{apartment.name}</option>
        {/each}
      </select>
    {/if}
  </div>

  {#if remind}
    <div class="note warn">
      Пора сохранить резервную копию: данные живут только в этом телефоне.
      <button class="btn quiet" onclick={() => go("data")}>Перейти к копии</button>
    </div>
  {/if}

  {#if all.length === 0}
    <div class="empty">Пока пусто. Запишите первый замер — три числа с прибора.</div>
  {:else}
    <input type="search" placeholder="Поиск" aria-label="Поиск по названию" bind:value={q} />
    {#if rooms.length}
      <select bind:value={roomFilter} aria-label="Комната">
        <option value="">Все комнаты</option>
        {#each rooms as room (room.id)}
          <option value={room.id}>{room.name}</option>
        {/each}
      </select>
    {/if}
    <div class="segment" role="group" aria-label="Оттенок">
      {#each TEMPERATURES as [key, label] (key)}
        <button aria-pressed={temperature === key} onclick={() => (temperature = key)}>{label}</button>
      {/each}
    </div>

    {#if list.length === 0}
      <div class="empty">Ничего не нашлось. Попробуйте изменить фильтры.</div>
    {:else}
      <div class="tiles">
        {#each list as card (card.id)}
          <div class="tile">
            <ColorPhoto color={card.hex} photo={card.photo} label={card.title} onopen={() => go(`card/${card.id}`)} />
            <button class="body" onclick={() => go(`card/${card.id}`)}>
              <strong>{card.title}</strong>
              <span class="small">{card.measuredWhat || roomName(card.roomId)}</span>
              <span class="small">{card.hex} · LRV {Math.round(card.lrv)}</span>
            </button>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<div class="actionbar">
  <button class="btn primary" onclick={() => go("new")}><Icon name="plus" size={18} />Новый замер</button>
</div>
