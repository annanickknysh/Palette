<script lang="ts">
  import { findNearest } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { cardById, deleteCard, go, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { FINISH_LABEL, ITEM_LABEL, MATERIAL_LABEL } from "../lib/format";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
  const room = $derived(card ? store.rooms.find((r) => r.id === card.roomId) : undefined);
  let confirmOpen = $state(false);

  const matches = $derived.by(() => {
    if (!card) return [] as Array<{ system: string; code: string; name?: string; deltaE: number }>;
    const out: Array<{ system: string; code: string; name?: string; deltaE: number }> = [];
    for (const system of ["AnnaN", "AnnaT", "AnnaD"] as const) {
      const best = findNearest(card.lab, store.palette, { system, limit: 1 })[0];
      if (best) out.push({ system, code: best.color.code, name: best.color.name, deltaE: best.deltaE });
    }
    return out;
  });

  const similar = $derived.by(() => {
    if (!card) return [] as Array<{ id: string; title: string; hex: string; deltaE: number }>;
    return store.cards
      .filter((c) => c.id !== card.id && c.apartmentId === card.apartmentId)
      .map((c) => ({
        id: c.id,
        title: c.title,
        hex: c.hex,
        deltaE:
          findNearest(
            card.lab,
            [{ id: c.id, system: "custom" as const, code: c.title, lab: c.lab, hex: c.hex }],
            { limit: 1 },
          )[0]?.deltaE ?? 999,
      }))
      .filter((c) => c.deltaE < 12)
      .sort((x, y) => x.deltaE - y.deltaE)
      .slice(0, 3);
  });

  async function remove(): Promise<void> {
    confirmOpen = false;
    if (!card) return;
    await deleteCard(card.id);
    toast("Карточка удалена", "warn");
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
      <button class="icon-btn" aria-label="Изменить" onclick={() => go(`card/${card.id}/edit`)}>✎</button>
    </div>

    <div class="preview" style={`background:${card.hex}`}></div>

    <div class="metrics">
      <div><span>HEX</span><strong>{card.hex}</strong></div>
      <div><span>LRV</span><strong>{Math.round(card.lrv)}</strong></div>
      <div><span>Lab</span><strong>{card.lab.L.toFixed(1)} · {card.lab.a.toFixed(1)} · {card.lab.b.toFixed(1)}</strong></div>
    </div>

    <p class="muted" style="margin:4px 0 16px">
      {card.measuredWhat || "место не указано"}{#if room} · {room.name}{/if}
      · {ITEM_LABEL[card.itemType]} · {MATERIAL_LABEL[card.material].toLowerCase()},
      {FINISH_LABEL[card.finish].toLowerCase()}
    </p>

    <div class="card">
      <div class="card-title">Ближайшие в палитрах</div>
      {#each matches as match (match.system)}
        <div class="match-row">
          <span>{match.system}</span>
          <span>{match.code}{#if match.name} · {match.name}{/if} · ΔE {match.deltaE.toFixed(2)}</span>
        </div>
      {/each}
      {#if matches.length === 0}
        <p class="muted">Справочник пуст — добавьте палитру на вкладке «Данные».</p>
      {/if}
      <p class="muted" style="margin-top:8px">
        Только из вашего справочника. ΔE меньше 2 — отличие едва заметно.
      </p>
    </div>

    {#if similar.length}
      <div class="card">
        <div class="card-title">Похожие ваши карточки</div>
        {#each similar as item (item.id)}
          <button class="match-row as-button" onclick={() => go(`card/${item.id}`)}>
            <span class="dot" style={`background:${item.hex}`}></span>
            <span style="flex:1;text-align:left">{item.title}</span>
            <span class="muted">ΔE {item.deltaE.toFixed(1)}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if card.photo}
      <div class="photo-block">
        <img class="photo" src={card.photo} alt="Фото замера" />
        <button class="link" onclick={() => go(`pipette/${card.id}`)}>Выровнять фото по замеру</button>
        <p class="muted" style="margin-top:6px">
          Пипетка не меняет цвет карточки — она правит фотографию, чтобы снимок
          выглядел ближе к измеренному цвету.
        </p>
      </div>
    {:else}
      <div class="notice">
        Фото нет. Добавьте его в карточке — тогда появится выравнивание снимка
        по измеренному цвету.
      </div>
    {/if}

    <div class="row" style="margin-top:16px">
      <button class="ghost" onclick={() => go(`card/${card.id}/edit`)}>Изменить</button>
      <button class="ghost" onclick={() => go("rooms")}>Добавить в комнату</button>
    </div>

    <button class="danger" style="margin-top:16px" onclick={() => (confirmOpen = true)}>
      Удалить карточку
    </button>
  </div>

  <Modal
    open={confirmOpen}
    title="Удалить карточку?"
    text="Карточка исчезнет из списка и из комнат. Отменить это будет нельзя."
    confirmText="Удалить"
    danger
    onconfirm={remove}
    oncancel={() => (confirmOpen = false)}
  />
{/if}
