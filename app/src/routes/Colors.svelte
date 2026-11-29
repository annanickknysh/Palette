<script lang="ts">
  import ColorPhoto from "../components/ColorPhoto.svelte";
  import Icon from "../components/Icon.svelte";
  import { needsBackup, temperatureOf, type Temperature } from "@palette/core";
  import { MATERIAL_LABEL } from "../lib/format";
  import { cardsOf, go, roomsOf, store } from "../lib/state.svelte";

  let q = $state("");
  let roomFilter = $state("");
  let temperature = $state<Temperature | "">("");
  let materialFilter = $state("");
  // Запоминаем порядок, чтобы он не сбрасывался при переходе в карточку и обратно.
  let grouping = $state(readGrouping());

  function readGrouping(): string {
    try {
      return localStorage.getItem("grouping") ?? "date";
    } catch {
      return "date";
    }
  }

  function rememberGrouping(): void {
    try {
      localStorage.setItem("grouping", grouping);
    } catch {
      // без памяти браузера просто не запоминаем
    }
  }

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
      if (materialFilter && card.material !== materialFilter) return false;
      return true;
    }),
  );

  const remind = $derived(
    needsBackup({ changes: store.backup.changes, since: store.backup.since, now: Date.now() }),
  );

  const roomName = (id?: string): string =>
    rooms.find((r) => r.id === id)?.name ?? "Без комнаты";

  const groups = $derived.by(() => {
    if (grouping === "date") return [{ title: "", cards: list }];
    const named =
      grouping === "room"
        ? [...rooms.map((r) => [r.name, list.filter((c) => c.roomId === r.id)] as const),
           ["Без комнаты", list.filter((c) => !rooms.some((r) => r.id === c.roomId))] as const]
        : Object.entries(MATERIAL_LABEL).map(([key, label]) => [label, list.filter((c) => c.material === key)] as const);
    return named.filter(([, cards]) => cards.length).map(([title, cards]) => ({ title, cards }));
  });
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
    <div class="empty">Пока пусто. Запишите первый замер или загрузите файл с прибора.</div>
    <button class="btn block" onclick={() => go("import")}>Загрузить с прибора</button>
  {:else}
    <input type="search" placeholder="Поиск" aria-label="Поиск по названию" bind:value={q} />
    <div class="cols2">
      <select bind:value={roomFilter} aria-label="Комната">
        <option value="">Все комнаты</option>
        {#each rooms as room (room.id)}
          <option value={room.id}>{room.name}</option>
        {/each}
      </select>
      <select bind:value={materialFilter} aria-label="Материал">
        <option value="">Материалы</option>
        {#each Object.entries(MATERIAL_LABEL) as [key, label] (key)}
          <option value={key}>{label}</option>
        {/each}
      </select>
    </div>
    <select bind:value={grouping} onchange={rememberGrouping} aria-label="Порядок">
      <option value="date">Сначала новые</option>
      <option value="room">По комнатам</option>
      <option value="material">По материалам</option>
    </select>
    <div class="segment" role="group" aria-label="Оттенок">
      {#each TEMPERATURES as [key, label] (key)}
        <button aria-pressed={temperature === key} onclick={() => (temperature = key)}>{label}</button>
      {/each}
    </div>

    {#if list.length === 0}
      <div class="empty">Ничего не нашлось. Попробуйте изменить фильтры.</div>
    {:else}
      {#each groups as group, g (g)}
        {#if group.title}
          <h2 class="group-title">{group.title}</h2>
        {/if}
        <div class="tiles">
          {#each group.cards as card (card.id)}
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
      {/each}
    {/if}
    <button class="btn quiet block" onclick={() => go("import")}>Загрузить с прибора</button>
  {/if}
</div>

<div class="actionbar">
  <button class="btn primary" onclick={() => go("new")}><Icon name="plus" size={18} />Новый замер</button>
  <button class="btn" onclick={() => go("try")}>Примерить</button>
</div>
