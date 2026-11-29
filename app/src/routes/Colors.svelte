<script lang="ts">
  import { cardsOf, go, roomsOf, store } from "../lib/state.svelte";

  const TYPE_LABEL: Record<string, string> = {
    walls: "Стены",
    floor: "Пол",
    ceiling: "Потолок",
    furniture: "Мебель",
    textile: "Текстиль",
    decor: "Декор",
  };

  let q = $state("");
  let roomFilter = $state("");
  let typeFilter = $state("");

  const rooms = $derived(roomsOf(store.currentApartmentId));

  const list = $derived(
    cardsOf(store.currentApartmentId).filter((card) => {
      const text = `${card.title} ${card.measuredWhat}`.toLowerCase();
      if (q && !text.includes(q.toLowerCase())) return false;
      if (roomFilter && card.roomId !== roomFilter) return false;
      if (typeFilter && card.itemType !== typeFilter) return false;
      return true;
    }),
  );

  const roomName = (id?: string): string =>
    rooms.find((r) => r.id === id)?.name ?? "Без комнаты";
</script>

<div class="screen">
  <div class="topbar">
    <h1>Мои цвета</h1>
    {#if store.apartments.length > 1}
      <select
        style="margin-left:auto;max-width:160px"
        bind:value={store.currentApartmentId}
        aria-label="Квартира"
      >
        {#each store.apartments as apartment (apartment.id)}
          <option value={apartment.id}>{apartment.name}</option>
        {/each}
      </select>
    {/if}
  </div>

  <div class="field">
    <input type="search" placeholder="Поиск по названию" bind:value={q} />
  </div>

  <div class="row" style="margin-bottom:16px">
    <select bind:value={roomFilter} aria-label="Комната">
      <option value="">Все комнаты</option>
      {#each rooms as room (room.id)}
        <option value={room.id}>{room.name}</option>
      {/each}
    </select>
    <select bind:value={typeFilter} aria-label="Предмет">
      <option value="">Все предметы</option>
      {#each Object.entries(TYPE_LABEL) as [key, label] (key)}
        <option value={key}>{label}</option>
      {/each}
    </select>
  </div>

  {#if list.length === 0}
    <div class="empty">
      {#if q || roomFilter || typeFilter}
        Ничего не нашлось. Попробуйте изменить фильтры.
      {:else}
        Пока пусто. Запишите первый замер — три числа с прибора.<br /><br />
        <button class="primary" style="max-width:260px" onclick={() => go("new")}>Новый замер</button>
      {/if}
    </div>
  {:else}
    <p class="muted" style="margin:0 0 10px">{list.length} {list.length === 1 ? "цвет" : "цветов"}</p>
    {#each list as card (card.id)}
      <button
        class="card"
        style="display:block;width:100%;text-align:left;cursor:pointer"
        onclick={() => go(`card/${card.id}`)}
      >
        <div class="swatch-row">
          <div class="swatch" style={`background:${card.hex}`}></div>
          <div style="min-width:0">
            <div style="font-weight:600;font-size:16px">{card.title || "Без названия"}</div>
            <div class="muted" style="margin-top:2px">
              {card.measuredWhat || roomName(card.roomId)}
            </div>
            <div class="muted" style="margin-top:4px">
              {card.hex} · LRV {Math.round(card.lrv)} · {TYPE_LABEL[card.itemType] ?? ""}
            </div>
          </div>
        </div>
      </button>
    {/each}
  {/if}
</div>

<button class="fab" aria-label="Новый замер" onclick={() => go("new")}>＋</button>
