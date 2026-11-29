<script lang="ts">
  /**
   * Выбор цветов для комнаты: крупные образцы вместо системного списка,
   * сначала цвета этой комнаты, можно отметить несколько сразу.
   */
  import type { StoredCard } from "../lib/db";

  interface Props {
    /** Все цвета квартиры. */
    cards: StoredCard[];
    roomId: string;
    roomName: string;
    /** Карточки, которые уже стоят в комнате: помечаем, но выбрать можно (стены и потолок одним цветом). */
    used: string[];
    preselected?: string;
    /** Выбрать один цвет: нажатие сразу выбирает. */
    single?: boolean;
    /** Квартиры: тогда вместо «эта комната / все» фильтр по квартирам. */
    groups?: Array<{ id: string; name: string }>;
    startGroup?: string;
    onadd: (cardIds: string[]) => void;
    onclose: () => void;
  }

  let { cards, roomId, roomName, used, preselected, single = false, groups = [], startGroup, onadd, onclose }: Props = $props();

  /** Только квартиры, где есть цвета. */
  const filled = $derived(groups.filter((g) => cards.some((c) => c.apartmentId === g.id)));
  let group = $state(cards.some((c) => c.apartmentId === startGroup) ? startGroup! : "");
  const own = $derived(groups.length ? [] : cards.filter((c) => c.roomId === roomId));
  const pool = $derived(groups.length ? cards.filter((c) => !group || c.apartmentId === group) : cards);
  const groupName = (id: string): string => groups.find((g) => g.id === id)?.name ?? "";
  const first = cards.find((c) => c.id === preselected);
  const startsInRoom = first ? first.roomId === roomId : cards.some((c) => c.roomId === roomId);

  let scope = $state<"room" | "all">(startsInRoom ? "room" : "all");
  let query = $state("");
  let selected = $state<string[]>(preselected ? [preselected] : []);

  const shown = $derived.by(() => {
    const text = query.trim().toLowerCase();
    return (scope === "room" && !groups.length ? own : pool)
      .filter((c) => !text || `${c.title} ${c.measuredWhat}`.toLowerCase().includes(text))
      .toSorted((a, b) => Number(b.roomId === roomId) - Number(a.roomId === roomId) || a.title.localeCompare(b.title, "ru"));
  });

  function toggle(id: string): void {
    if (single) return onadd([id]);
    selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
  }
</script>

<div class="overlay" role="presentation" onclick={onclose}>
  <div
    class="sheet picker"
    role="dialog"
    aria-modal="true"
    aria-label="Выбор цветов"
    tabindex="-1"
    onclick={(event) => event.stopPropagation()}
    onkeydown={(event) => event.key === "Escape" && onclose()}
  >
    <h2>{single ? "Какой цвет примерить" : `Цвета для комнаты «${roomName}»`}</h2>

    {#if own.length && own.length < cards.length}
      <div class="segment" role="group" aria-label="Какие цвета показать">
        <button aria-pressed={scope === "room"} onclick={() => (scope = "room")}>Эта комната · {own.length}</button>
        <button aria-pressed={scope === "all"} onclick={() => (scope = "all")}>Все · {cards.length}</button>
      </div>
    {/if}

    {#if filled.length > 1}
      <div class="chips" role="group" aria-label="Откуда взять цвет">
        {#each filled as item (item.id)}
          <button aria-pressed={group === item.id} onclick={() => (group = item.id)}>{item.name}</button>
        {/each}
        <button aria-pressed={group === ""} onclick={() => (group = "")}>Все</button>
      </div>
    {/if}

    <input type="search" bind:value={query} placeholder="Поиск по названию" aria-label="Поиск по названию" />

    <div class="picker-list">
      {#each shown as card (card.id)}
        <button class="choice" aria-pressed={selected.includes(card.id)} onclick={() => toggle(card.id)}>
          <span class="chip" style={`background:${card.hex}`}>
            {#if selected.includes(card.id)}<span class="mark" aria-hidden="true">✓</span>{/if}
          </span>
          <span class="name">{card.title}</span>
          {#if filled.length > 1 && !group}<span class="small">{groupName(card.apartmentId)}</span>{/if}
          {#if used.includes(card.id)}<span class="small">уже в комнате</span>{/if}
        </button>
      {:else}
        <p class="empty">Ничего не найдено.</p>
      {/each}
    </div>

    {#if single}
      <button class="btn" onclick={onclose}>Отмена</button>
    {:else}
      <div class="cols2">
        <button class="btn" onclick={onclose}>Отмена</button>
        <button class="btn primary" disabled={selected.length === 0} onclick={() => onadd(selected)}>
          Добавить{selected.length ? ` · ${selected.length}` : ""}
        </button>
      </div>
    {/if}
  </div>
</div>
