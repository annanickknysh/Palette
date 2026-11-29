<script lang="ts">
  import { deltaE2000, findNearest, inGamut, labToHex, labToLch, qualityText } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { cardById, deleteCard, go, roomsOf, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { FINISH_LABEL, ITEM_LABEL, MATERIAL_LABEL, SYSTEM_LABEL, formatDate, signed } from "../lib/format";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
  const rooms = $derived(card ? roomsOf(card.apartmentId) : []);
  const room = $derived(rooms.find((r) => r.id === card?.roomId));
  const lch = $derived(card ? labToLch(card.lab) : null);
  let confirmOpen = $state(false);
  let targetRoom = $state(cardById(id)?.roomId ?? "");

  const matches = $derived(
    (["AnnaN", "AnnaT", "AnnaD"] as const).map((system) => ({
      system,
      best: card ? findNearest(card.lab, store.palette, { system, limit: 1 })[0] : undefined,
    })),
  );

  const similar = $derived(
    card
      ? store.cards
          .filter((c) => c.id !== card.id && c.apartmentId === card.apartmentId)
          .map((c) => ({ card: c, deltaE: deltaE2000(card.lab, c.lab) }))
          .filter((c) => c.deltaE < 12)
          .sort((x, y) => x.deltaE - y.deltaE)
          .slice(0, 3)
      : [],
  );

  async function remove(): Promise<void> {
    confirmOpen = false;
    if (!card) return;
    await deleteCard(card.id);
    toast("Карточка удалена", "warn");
    go("colors");
  }
</script>

{#if !card || !lch}
  <div class="screen"><p class="empty">Карточка не найдена.</p></div>
{:else}
  <div class="screen">
    <div class="topbar">
      <button class="btn icon-btn" aria-label="Назад" onclick={() => go("colors")}>←</button>
      <h1>{card.title}</h1>
      <button class="btn icon-btn" aria-label="Изменить" onclick={() => go(`card/${card.id}/edit`)}>✎</button>
    </div>

    <div class="hero" style={`background:${card.hex}`}></div>

    <p class="muted break">
      {card.measuredWhat || "Место не указано"} · {room?.name ?? "без комнаты"}<br />
      {ITEM_LABEL[card.itemType]}, {MATERIAL_LABEL[card.material].toLowerCase()}, {FINISH_LABEL[card.finish].toLowerCase()}
    </p>

    <div class="card">
      <dl class="values">
        <div><dt>HEX</dt><dd>{card.hex}</dd></div>
        <div><dt>LRV (расчётный)</dt><dd>{Math.round(card.lrv)}</dd></div>
        <div><dt>Lab с прибора</dt><dd>{card.lab.L.toFixed(1)} / {signed(card.lab.a)} / {signed(card.lab.b)}</dd></div>
        <div><dt>LCh</dt><dd>{lch.L.toFixed(1)} / {lch.C.toFixed(1)} / {Math.round(lch.h)}°</dd></div>
      </dl>
      <p class="small">
        Замер: {card.illuminant === "unknown" ? "освещение неизвестно" : card.illuminant},
        {card.observer === "unknown" ? "наблюдатель неизвестен" : `${card.observer}°`},
        {card.device || "прибор неизвестен"}, {formatDate(card.createdAt)}.
        HEX, LCh и LRV посчитаны как для D65/2°.
      </p>
      {#if !inGamut(card.lab)}
        <p class="note warn">Экран не может показать этот цвет точно — плашка приблизительная.</p>
      {/if}
    </div>

    <div class="card">
      <h2>Ближайшие в палитрах</h2>
      {#each matches as match (match.system)}
        <div class="row">
          <span class="swatch" style={match.best ? `background:${labToHex(match.best.color.lab)}` : ""}></span>
          <span>
            <span class="small">{SYSTEM_LABEL[match.system]}</span><br />
            {#if match.best}
              <strong>{match.best.color.code}</strong>
              {#if match.best.color.name}{match.best.color.name}{/if}
              <br /><span class="small">{qualityText(match.best.deltaE)}</span>
            {:else}
              <span class="muted">нет в справочнике</span>
            {/if}
          </span>
          <span class="end">{match.best ? `ΔE ${match.best.deltaE.toFixed(1)}` : ""}</span>
        </div>
      {/each}
      <p class="small">Только из вашего справочника. ΔE меньше 2 — отличие едва заметно.</p>
    </div>

    {#if similar.length}
      <div class="card">
        <h2>Похожие ваши цвета</h2>
        {#each similar as item (item.card.id)}
          <button class="row" onclick={() => go(`card/${item.card.id}`)}>
            <span class="swatch" style={`background:${item.card.hex}`}></span>
            <span>{item.card.title}</span>
            <span class="end">ΔE {item.deltaE.toFixed(1)}</span>
          </button>
        {/each}
      </div>
    {/if}

    <div class="card">
      <h2>Фото</h2>
      {#if card.photo}
        <img class="photo" src={card.photo} alt="Фото замера" />
        <button class="btn block" onclick={() => go(`pipette/${card.id}`)}>Пипетка: поправить цвет фото</button>
      {:else}
        <p class="muted">Фото нет. С фото можно будет поправить его цвет по замеру.</p>
        <button class="btn block" onclick={() => go(`card/${card.id}/edit`)}>Добавить фото</button>
      {/if}
    </div>

    <div class="card">
      <h2>Примерить в комнате</h2>
      {#if rooms.length}
        <div class="inline">
          <select bind:value={targetRoom} aria-label="Комната">
            <option value="">Выберите комнату</option>
            {#each rooms as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
          <button class="btn" disabled={!targetRoom} onclick={() => go(`room/${targetRoom}/${card.id}`)}>Открыть</button>
        </div>
      {:else}
        <button class="btn block" onclick={() => go("rooms")}>Создать комнату</button>
      {/if}
    </div>

    <button class="btn primary block" onclick={() => go(`new/${card.id}`)}>Ещё замер этого предмета</button>
    <button class="btn danger block" onclick={() => (confirmOpen = true)}>Удалить карточку</button>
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
