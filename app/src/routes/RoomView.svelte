<script lang="ts">
  import CardPicker from "../components/CardPicker.svelte";
  import RoomScheme from "../components/RoomScheme.svelte";
  import Icon from "../components/Icon.svelte";
  import {
    checkCompatibility, explainCheck, fixCheck, guessRole, labToHex, normalizeShares,
    type CheckId, type Fix, type Role, type RuleColor,
  } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { addRoomItems, cardById, deleteRoomItem, draft, go, setRole, setShare, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { LEVEL_LABEL, ROLE_LABEL, ROLE_SHARE, signed } from "../lib/format";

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

  /** Элементы с живыми карточками: номера в colors совпадают с номерами здесь. */
  const live = $derived(
    items.flatMap((item) => {
      const card = cardById(item.cardId);
      return card ? [{ item, card }] : [];
    }),
  );
  const colors = $derived(live.map(({ item, card }): RuleColor => ({ role: item.role, label: card.title, lab: card.lab })));

  // Сумму долей не проверяем: проценты и так пересчитываются до 100.
  const checks = $derived(checkCompatibility(colors));

  /** Раскрытая проверка; замены считаем только когда окно открыто. */
  let explaining = $state<CheckId | null>(null);
  const checked = $derived(checks.find((c) => c.id === explaining));
  const explanation = $derived(explaining ? explainCheck(explaining, colors) : null);
  const fixes = $derived(explaining ? fixCheck(explaining, colors) : []);

  function tryFix(fix: Fix): void {
    const target = live[fix.index];
    if (!target) return;
    draft.next = { roomId: id, itemId: target.item.id, role: target.item.role, lab: { ...fix.lab } };
    go(`try/-/${id}`);
  }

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
          {#if check.level === "ok"}
            <p>
              <strong class="ok">{check.title}: {LEVEL_LABEL[check.level]}</strong><br />
              <span class="muted">{check.text}</span>
            </p>
          {:else}
            <button class="check" onclick={() => (explaining = check.id)}>
              <strong class={check.level}>{check.title}: {LEVEL_LABEL[check.level]}</strong><br />
              <span class="muted">{check.text}</span>
              <span class="more">Почему и как исправить</span>
            </button>
          {/if}
        {/each}
        <p class="small">Это подсказки по правилам, решаете вы.</p>
      </div>
    {/if}
  </div>

  {#if checked && explanation}
    <div class="overlay" role="presentation" onclick={() => (explaining = null)}>
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={checked.title}
        tabindex="-1"
        onclick={(event) => event.stopPropagation()}
        onkeydown={(event) => event.key === "Escape" && (explaining = null)}
      >
        <h2>{checked.title}: {LEVEL_LABEL[checked.level]}</h2>
        <p>{explanation.why}</p>
        {#each explanation.culprits as index (index)}
          {@const entry = live[index]}
          {#if entry}
            <div class="row">
              <span class="swatch" style={`background:${entry.card.hex}`}></span>
              <span><strong>{ROLE_LABEL[entry.item.role]}</strong><br /><span class="small">{entry.card.title}</span></span>
              <span></span>
            </div>
          {/if}
        {/each}
        <p class="muted">{explanation.advice}</p>

        {#if fixes.length}
          <h2>Что можно заменить</h2>
          {#each fixes as fix, n (n)}
            {@const entry = live[fix.index]}
            {#if entry}
              <div class="option">
                <div class="change">
                  <span class="chipbox"><i style={`background:${entry.card.hex}`}></i><span class="small">было</span></span>
                  <span class="chipbox"><i style={`background:${labToHex(fix.lab)}`}></i><span class="small">стало</span></span>
                </div>
                <p><strong>{ROLE_LABEL[entry.item.role]}: {fix.change}</strong></p>
                <p class="small break">
                  {entry.card.title} · {labToHex(fix.lab)} · Lab {fix.lab.L} / {signed(fix.lab.a)} / {signed(fix.lab.b)}
                  {#if !fix.full}<br />Только первый шаг: одной заменой замечание не снять.{/if}
                </p>
                <button class="btn" onclick={() => tryFix(fix)}>Посмотреть в комнате</button>
              </div>
            {/if}
          {/each}
        {/if}
        <button class="btn quiet" onclick={() => (explaining = null)}>Закрыть, оставить как есть</button>
      </div>
    </div>
  {/if}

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
