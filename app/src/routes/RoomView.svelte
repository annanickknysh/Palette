<script lang="ts">
  import { checkCompatibility, normalizeShares, type RuleColor } from "@palette/core";
  import {
    addRoomItem,
    cardById,
    deleteRoomItem,
    go,
    store,
  } from "../lib/state.svelte";

  let { id }: { id: string } = $props();

  const room = $derived(store.rooms.find((r) => r.id === id));
  const items = $derived(store.roomItems.filter((item) => item.roomId === id));

  let role = $state("walls");
  let cardId = $state("");
  let share = $state("20");

  const ROLE_LABEL: Record<string, string> = {
    walls: "Стены",
    floor: "Пол",
    ceiling: "Потолок",
    furniture: "Мебель",
    textile: "Текстиль",
    accent: "Акцент",
  };

  const cards = $derived(store.cards.filter((c) => c.apartmentId === room?.apartmentId));

  const normalized = $derived(normalizeShares(items.map((i) => i.share)));

  const colors = $derived(
    items.flatMap((item) => {
      const card = cardById(item.cardId);
      return card ? [{ role: item.role, label: card.title, lab: card.lab }] : [];
    }),
  );

  const checks = $derived(
    checkCompatibility(
      colors,
      normalized.values,
    ),
  );

  async function add(): Promise<void> {
    const value = Number(share.replace(",", "."));
    if (!cardId || !Number.isFinite(value)) return;
    await addRoomItem({
      roomId: id,
      role: role as never,
      cardId,
      share: value,
    });
    cardId = "";
  }
</script>

{#if !room}
  <div class="screen"><p class="empty">Комната не найдена.</p></div>
{:else}
  <div class="screen">
    <div class="topbar">
      <button class="back" aria-label="Назад" onclick={() => go("rooms")}>←</button>
      <h1>{room.name}</h1>
    </div>

    {#if items.length === 0}
      <div class="empty">Пока пусто. Добавьте цвета и укажите их роль и долю.</div>
    {:else}
      {#each items as item, index (item.id)}
        {@const card = cardById(item.cardId)}
        <div class="card">
          <div class="swatch-row">
            <div class="swatch" style={`background:${card?.hex ?? "#ccc"}`}></div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600">{ROLE_LABEL[item.role] ?? item.role}</div>
              <div class="muted">{card?.title ?? "карточка удалена"} · {Math.round(normalized.values[index] ?? 0)}%</div>
            </div>
            <button class="danger" aria-label="Убрать" onclick={() => deleteRoomItem(item.id)}>✕</button>
          </div>
        </div>
      {/each}

      {#if normalized.adjusted}
        <p class="muted">Сумма долей была не 100% — приложение нормировало автоматически.</p>
      {/if}

      <div class="card">
        <h2 style="margin-bottom:10px">Проверка сочетания</h2>
        {#each checks as check (check.id)}
          <div style="margin-bottom:10px">
            <div class:level-ok={check.level === "ok"} class:level-warn={check.level === "warn"} class:level-risk={check.level === "risk"} style="font-weight:600">
              {check.title}
            </div>
            <div class="muted">{check.text}</div>
          </div>
        {/each}
        <p class="muted">Это подсказки по правилам, решаете вы.</p>
      </div>
    {/if}

    <h2 style="margin:20px 0 10px">Добавить элемент</h2>

    <div class="field">
      <label for="role">Роль</label>
      <select id="role" bind:value={role}>
        {#each Object.entries(ROLE_LABEL) as [key, label] (key)}
          <option value={key}>{label}</option>
        {/each}
      </select>
    </div>

    <div class="field">
      <label for="card">Цвет</label>
      <select id="card" bind:value={cardId}>
        <option value="">Выберите карточку</option>
        {#each cards as card (card.id)}
          <option value={card.id}>{card.title} · {card.hex}</option>
        {/each}
      </select>
    </div>

    <div class="field">
      <label for="share">Доля, %</label>
      <input id="share" inputmode="decimal" bind:value={share} />
    </div>

    <button class="ghost" style="width:100%" onclick={add}>Добавить в комнату</button>
  </div>
{/if}
