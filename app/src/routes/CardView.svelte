<script lang="ts">
  import { findNearest, lrvFromLab } from "@palette/core";
  import { cardById, deleteCard, go, roomsOf, store } from "../lib/state.svelte";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
  const room = $derived(card ? store.rooms.find((r) => r.id === card.roomId) : undefined);

  const matches = $derived(
    card
      ? (["AnnaN", "AnnaT", "AnnaD"] as const).map((system) => ({
          system,
          best: findNearest(card.lab, store.palette, { system, limit: 1 })[0],
        }))
      : [],
  );

  async function onDelete(): Promise<void> {
    if (!card) return;
    if (!confirm(`Удалить карточку «${card.title}»?`)) return;
    await deleteCard(card.id);
    go("colors");
  }
</script>

{#if !card}
  <div class="screen"><p class="empty">Карточка не найдена.</p></div>
{:else}
  <div class="screen">
    <div class="topbar">
      <button class="back" aria-label="Назад" onclick={() => go("colors")}>←</button>
      <h1>{card.title}</h1>
    </div>

    <div class="swatch big" style={`background:${card.hex}`}></div>

    <div class="card" style="margin-top:16px">
      <table class="table">
        <tbody>
          <tr><td>Lab</td><td>{card.lab.L.toFixed(1)} · {card.lab.a.toFixed(1)} · {card.lab.b.toFixed(1)}</td></tr>
          <tr><td>HEX</td><td>{card.hex}</td></tr>
          <tr><td>LRV</td><td>{Math.round(card.lrv)}</td></tr>
          <tr><td>Где</td><td>{card.measuredWhat || "—"}</td></tr>
          <tr><td>Комната</td><td>{room?.name ?? "без комнаты"}</td></tr>
          <tr><td>Условия</td><td>{card.illuminant} / {String(card.observer)}°</td></tr>
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 style="margin-bottom:8px">Ближайшие в палитрах</h2>
      {#each matches as match (match.system)}
        <div style="display:flex;justify-content:space-between;padding:5px 0">
          <span>{match.system}</span>
          {#if match.best}
            <span>
              {match.best.color.code}
              {#if match.best.color.name}· {match.best.color.name}{/if}
              · ΔE {match.best.deltaE.toFixed(2)}
            </span>
          {:else}
            <span class="muted">нет в справочнике</span>
          {/if}
        </div>
      {/each}
      <p class="muted" style="margin-top:8px">
        Только из вашего справочника. ΔE меньше 2 — отличие едва заметно.
      </p>
    </div>

    {#if card.photo}
      <img class="photo" src={card.photo} alt="Фото замера" />
    {/if}

    <div class="row" style="margin:16px 0">
      <button class="ghost" onclick={() => go(`pipette/${card.id}`)}>Поправить пипеткой</button>
      <button class="ghost" onclick={() => go("rooms")}>В комнату</button>
    </div>

    <button class="danger" onclick={onDelete}>Удалить карточку</button>
  </div>
{/if}
