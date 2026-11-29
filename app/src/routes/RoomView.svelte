<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { checkCompatibility, normalizeShares, type Role, type RuleColor } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { addRoomItem, cardById, deleteRoomItem, go, setShare, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { LEVEL_LABEL, ROLE_LABEL, ROLE_SHARE } from "../lib/format";

  let { id, addCardId }: { id: string; addCardId?: string } = $props();

  const room = $derived(store.rooms.find((r) => r.id === id));
  const items = $derived(store.roomItems.filter((item) => item.roomId === id));
  const cards = $derived(store.cards.filter((c) => c.apartmentId === room?.apartmentId));

  let role = $state<Role>("walls");
  let cardId = $state(addCardId ?? "");
  let share = $state(String(ROLE_SHARE.walls));
  let removing = $state<string | null>(null);

  const normalized = $derived(normalizeShares(items.map((i) => i.share)));

  const colors = $derived(
    items.flatMap((item): RuleColor[] => {
      const card = cardById(item.cardId);
      return card ? [{ role: item.role, label: card.title, lab: card.lab }] : [];
    }),
  );

  const checks = $derived(checkCompatibility(colors, items.map((i) => i.share)));
  const chosen = $derived(cardById(cardId));

  async function add(): Promise<void> {
    const value = Number(share.replace(",", "."));
    if (!cardId || !Number.isFinite(value) || value <= 0) {
      toast("Выберите цвет и долю больше нуля", "warn");
      return;
    }
    await addRoomItem({ roomId: id, role, cardId, share: value });
    toast("Добавлено в комнату");
    cardId = "";
  }

  async function remove(): Promise<void> {
    const itemId = removing;
    removing = null;
    if (itemId) await deleteRoomItem(itemId);
  }
</script>

{#if !room}
  <div class="screen"><p class="empty">Комната не найдена.</p></div>
{:else}
  <div class="screen">
    <div class="topbar">
      <button class="btn icon-btn" aria-label="Назад" onclick={() => go("rooms")}><Icon name="back" /></button>
      <h1>{room.name}</h1>
    </div>

    {#if items.length === 0}
      <div class="empty">Пока пусто. Добавьте цвета: стены, пол, мебель, акцент.</div>
    {:else}
      <div class="stripe" role="img" aria-label="Цвета комнаты в пропорциях площади">
        {#each items as item, index (item.id)}
          <div style={`flex-grow:${normalized.values[index]};background:${cardById(item.cardId)?.hex ?? "#ccc"}`}></div>
        {/each}
      </div>

      <div class="card">
        {#each items as item, index (item.id)}
          {@const card = cardById(item.cardId)}
          <div>
            <div class="row">
              <span class="swatch" style={`background:${card?.hex ?? "#ccc"}`}></span>
              <span>
                <strong>{ROLE_LABEL[item.role]}</strong> · {Math.round(normalized.values[index] ?? 0)}%<br />
                <span class="small">{card?.title ?? "карточка удалена"}</span>
              </span>
              <button class="btn icon-btn" aria-label={`Убрать: ${ROLE_LABEL[item.role]}`} onclick={() => (removing = item.id)}><Icon name="close" /></button>
            </div>
            <input
              type="range"
              min="1"
              max="100"
              value={item.share}
              aria-label={`Доля: ${ROLE_LABEL[item.role]}`}
              onchange={(event) => setShare(item.id, Number(event.currentTarget.value))}
            />
          </div>
        {/each}
        {#if normalized.adjusted}
          <p class="small">Проценты пересчитаны так, чтобы вместе было 100.</p>
        {/if}
      </div>

      <div class="card">
        <h2>Проверка сочетания</h2>
        {#each checks as check (check.id)}
          <p>
            <strong class={check.level === "ok" ? "ok" : check.level}>{check.title}: {LEVEL_LABEL[check.level]}</strong><br />
            <span class="muted">{check.text}</span>
          </p>
        {/each}
        <p class="small">Это подсказки по правилам, решаете вы.</p>
      </div>
    {/if}

    <div class="card">
      <h2>Добавить элемент</h2>
      {#if cards.length === 0}
        <p class="muted">Сначала запишите хотя бы один замер.</p>
        <button class="btn block" onclick={() => go("new")}>Новый замер</button>
      {:else}
        <div class="field">
          <label for="card">Цвет</label>
          <div class="row">
            <span class="swatch" style={chosen ? `background:${chosen.hex}` : ""}></span>
            <select id="card" bind:value={cardId} style="grid-column: 2 / -1">
              <option value="">Выберите карточку</option>
              {#each cards as card (card.id)}
                <option value={card.id}>{card.title}</option>
              {/each}
            </select>
          </div>
        </div>
        <div class="cols2">
          <div class="field">
            <label for="role">Роль</label>
            <select id="role" bind:value={role} onchange={() => (share = String(ROLE_SHARE[role]))}>
              {#each Object.entries(ROLE_LABEL) as [key, label] (key)}
                <option value={key}>{label}</option>
              {/each}
            </select>
          </div>
          <div class="field">
            <label for="share">Доля, %</label>
            <input id="share" inputmode="decimal" bind:value={share} />
          </div>
        </div>
        <button class="btn primary block" onclick={add}>Добавить в комнату</button>
      {/if}
    </div>
  </div>

  <Modal
    open={removing !== null}
    title="Убрать из комнаты?"
    text="Сама карточка цвета останется."
    confirmText="Убрать"
    danger
    onconfirm={remove}
    oncancel={() => (removing = null)}
  />
{/if}
