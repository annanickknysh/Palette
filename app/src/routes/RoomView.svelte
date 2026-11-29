<script lang="ts">
  import CardPicker from "../components/CardPicker.svelte";
  import RoomScheme from "../components/RoomScheme.svelte";
  import Icon from "../components/Icon.svelte";
  import { checkCompatibility, guessRole, normalizeShares, type Role, type RuleColor } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { addRoomItems, cardById, deleteRoomItem, go, setRole, setShare, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { LEVEL_LABEL, ROLE_LABEL, ROLE_SHARE } from "../lib/format";

  let { id, addCardId }: { id: string; addCardId?: string } = $props();

  const room = $derived(store.rooms.find((r) => r.id === id));
  const items = $derived(store.roomItems.filter((item) => item.roomId === id));
  const cards = $derived(store.cards.filter((c) => c.apartmentId === room?.apartmentId));

  let picking = $state(Boolean(addCardId));
  /** Цвет, с которым пришли из карточки: отмечаем только при первом открытии. */
  let preselected = $state(addCardId);
  let removing = $state<string | null>(null);
  let opened = $state<string | null>(null);
  let view = $state<"scheme" | "stripes">("scheme");

  const normalized = $derived(normalizeShares(items.map((i) => i.share)));

  const colors = $derived(
    items.flatMap((item): RuleColor[] => {
      const card = cardById(item.cardId);
      return card ? [{ role: item.role, label: card.title, lab: card.lab }] : [];
    }),
  );

  const checks = $derived(checkCompatibility(colors, items.map((i) => i.share)));
  const parts = $derived(
    items.flatMap((item) => {
      const card = cardById(item.cardId);
      return card ? [{ role: item.role, color: card.hex, share: item.share }] : [];
    }),
  );

  const step = (id: string, value: number): Promise<void> => setShare(id, Math.max(1, Math.min(100, value)));

  /** Роль берём из типа предмета в карточке; вес роли делится между выбранными цветами. */
  async function add(cardIds: string[]): Promise<void> {
    closePicker();
    const chosen = cardIds.flatMap((cardId): Array<{ cardId: string; role: Role }> => {
      const card = cardById(cardId);
      return card ? [{ cardId, role: guessRole(card.title, card.itemType) }] : [];
    });
    await addRoomItems(
      chosen.map(({ cardId, role }) => {
        const same = chosen.filter((other) => other.role === role).length;
        return { roomId: id, role, cardId, share: Math.max(1, Math.round(ROLE_SHARE[role] / same)) };
      }),
    );
    toast("Добавлено в комнату");
  }

  function closePicker(): void {
    picking = false;
    preselected = undefined;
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
      {#if cards.length === 0}
        <div class="card">
          <p class="muted">Сначала запишите хотя бы один замер.</p>
          <button class="btn block" onclick={() => go("new")}>Новый замер</button>
        </div>
      {:else}
        <div class="cols2">
          <button class="btn primary" onclick={() => (picking = true)}>Добавить цвета</button>
          <button class="btn" onclick={() => go(`try/-/${id}`)}>Примерить</button>
        </div>
      {/if}
    {:else}
      <div class="segment" role="group" aria-label="Вид комнаты">
        <button aria-pressed={view === "scheme"} onclick={() => (view = "scheme")}>Схема</button>
        <button aria-pressed={view === "stripes"} onclick={() => (view = "stripes")}>Пропорции</button>
      </div>

      {#if view === "scheme"}
        <RoomScheme {parts} />
      {:else}
        <div class="stripe" role="img" aria-label="Цвета комнаты в пропорциях долей">
          {#each items as item, index (item.id)}
            <div style={`flex-grow:${normalized.values[index]};background:${cardById(item.cardId)?.hex ?? "#ccc"}`}></div>
          {/each}
        </div>
      {/if}

      {#if cards.length === 0}
        <div class="card">
          <p class="muted">Сначала запишите хотя бы один замер.</p>
          <button class="btn block" onclick={() => go("new")}>Новый замер</button>
        </div>
      {:else}
        <div class="cols2">
          <button class="btn primary" onclick={() => (picking = true)}>Добавить цвета</button>
          <button class="btn" onclick={() => go(`try/-/${id}`)}>Примерить</button>
        </div>
      {/if}

      <div class="card">
        {#each items as item, index (item.id)}
          {@const card = cardById(item.cardId)}
          <div class="share">
            <button
              class="row"
              aria-expanded={opened === item.id}
              onclick={() => (opened = opened === item.id ? null : item.id)}
            >
              <span class="swatch" style={`background:${card?.hex ?? "#ccc"}`}></span>
              <span>
                <strong>{ROLE_LABEL[item.role]}</strong> · {Math.round(normalized.values[index] ?? 0)}%<br />
                <span class="small">{card?.title ?? "карточка удалена"}</span>
              </span>
              <span class="end small">{opened === item.id ? "Свернуть" : "Изменить"}</span>
            </button>
            {#if opened === item.id}
              <div class="field">
                <label for={`role-${item.id}`}>Роль</label>
                <select
                  id={`role-${item.id}`}
                  value={item.role}
                  onchange={(event) => setRole(item.id, event.currentTarget.value as Role)}
                >
                  {#each Object.entries(ROLE_LABEL) as [key, label] (key)}
                    <option value={key}>{label}</option>
                  {/each}
                </select>
              </div>
              <p class="small">Вес элемента: {item.share}</p>
              <div class="stepper">
                <button class="btn" aria-label="Меньше" onclick={() => step(item.id, item.share - 1)}>−</button>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={item.share}
                  aria-label={`Доля: ${ROLE_LABEL[item.role]}`}
                  onchange={(event) => step(item.id, Number(event.currentTarget.value))}
                />
                <button class="btn" aria-label="Больше" onclick={() => step(item.id, item.share + 1)}>+</button>
              </div>
              <button class="btn danger" onclick={() => (removing = item.id)}>Убрать из комнаты</button>
            {/if}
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
  </div>

  {#if picking && cards.length}
    <CardPicker
      {cards}
      roomId={id}
      roomName={room.name}
      used={items.map((item) => item.cardId)}
      {preselected}
      onadd={add}
      onclose={closePicker}
    />
  {/if}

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
