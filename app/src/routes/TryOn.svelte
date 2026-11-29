<script lang="ts">
  /**
   * «Примерить»: новый цвет (замер или сохранённая карточка) в комнате.
   * Пока не нажали «Сохранить» или «Заменить», ничего не записывается.
   */
  import {
    PAIR_LABEL, findNearest, guessRole, labToHex, lrvFromLab, sameLab, suggestColors, tryOn,
    type ItemType, type Material, type Role, type Suggestion,
  } from "@palette/core";
  import CardPicker from "../components/CardPicker.svelte";
  import Icon from "../components/Icon.svelte";
  import Modal from "../components/Modal.svelte";
  import ColorInput from "../components/ColorInput.svelte";
  import type { Origin } from "../lib/origin";
  import RoomScheme from "../components/RoomScheme.svelte";
  import { uid, type StoredCard } from "../lib/db";
  import { addRoomItems, cardById, deleteRoomItem, draft, go, roomsOf, saveCard, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { ROLE_LABEL, ROLE_SHARE, signed } from "../lib/format";

  let { cardId, fromRoom }: { cardId?: string; fromRoom?: string } = $props();

  /** Крупные вещи обычно меняют, мелкие добавляют. */
  const REPLACED_BY_DEFAULT: Role[] = ["walls", "floor", "ceiling", "textile", "furniture", "wardrobe", "rug"];

  const first = cardById(cardId ?? "");
  const firstRole: Role = first ? guessRole(first.title, first.itemType) : "pillow";

  /** Замена, пришедшая из проверки комнаты: берём один раз. */
  const incoming = draft.next && draft.next.roomId === fromRoom ? draft.next : null;
  draft.next = null;

  let chosenId = $state(first?.id ?? "");
  let L = $state(incoming ? String(incoming.lab.L) : "");
  let a = $state(incoming ? String(incoming.lab.a) : "");
  let b = $state(incoming ? String(incoming.lab.b) : "");
  /** Какой именно элемент меняем, если их несколько с одной ролью. */
  let targetId = $state(incoming?.itemId ?? "");
  /** Комната по умолчанию: откуда пришли, своя комната карточки, иначе самая заполненная. */
  const filled = (id?: string): number => store.roomItems.filter((item) => item.roomId === id).length;
  const fallback =
    (filled(first?.roomId) ? first?.roomId : undefined) ??
    [...store.rooms].sort((x, y) => filled(y.id) - filled(x.id))[0]?.id;
  let roomId = $state(fromRoom ?? fallback ?? "");
  let role = $state<Role>(incoming?.role ?? firstRole);
  let replace = $state(incoming ? true : REPLACED_BY_DEFAULT.includes(firstRole));
  let shown = $state(Boolean(incoming));
  let title = $state("");
  let origin = $state<Origin | null>(null);
  const typed = $derived(!chosenId && origin && origin.key === `${L}|${a}|${b}` ? origin.text : undefined);
  let picking = $state(false);
  let confirming = $state(false);
  let busy = $state(false);

  /** Квартиры, где есть комнаты: примерять можно в любой, цвет брать тоже из любой. */
  const places = $derived(
    store.apartments.map((apartment) => ({ apartment, rooms: roomsOf(apartment.id) })).filter((p) => p.rooms.length),
  );
  const room = $derived(store.rooms.find((r) => r.id === roomId));
  const apartmentId = $derived(room?.apartmentId ?? store.currentApartmentId);
  const chosen = $derived(cardById(chosenId));

  const num = (value: string): number => (value.trim() === "" ? NaN : Number(value.replace(",", ".")));
  const manual = $derived({ L: num(L), a: num(a), b: num(b) });
  const manualValid = $derived(
    [manual.L, manual.a, manual.b].every(Number.isFinite) &&
      manual.L >= 0 &&
      manual.L <= 100 &&
      Math.abs(manual.a) <= 128 &&
      Math.abs(manual.b) <= 128,
  );
  const lab = $derived(chosen ? chosen.lab : manualValid ? manual : null);
  const hex = $derived(lab ? labToHex(lab) : null);

  /** Что стоит в комнате сейчас (без элементов с удалёнными карточками). */
  const items = $derived(
    store.roomItems.flatMap((item) => {
      const card = cardById(item.cardId);
      return item.roomId === roomId && card ? [{ ...item, card }] : [];
    }),
  );
  const sameRole = $derived(items.filter((item) => item.role === role));
  const replaced = $derived(
    !replace ? [] : sameRole.some((item) => item.id === targetId) ? sameRole.filter((item) => item.id === targetId) : sameRole,
  );
  /** Остальное в комнате; сам примеряемый цвет с собой не сравниваем. */
  const remaining = $derived(
    items.filter((item) => !replaced.includes(item) && !(item.role === role && twin(item.card))),
  );
  const newShare = $derived(
    replaced.length ? Math.min(100, replaced.reduce((sum, item) => sum + item.share, 0)) : ROLE_SHARE[role],
  );
  /** Тот же товар: сама карточка или её копия в этой квартире. */
  const twin = (card: StoredCard): boolean =>
    Boolean(chosen) && (card.id === chosenId || (card.title === chosen!.title && sameLab(card.lab, chosen!.lab)));
  const alreadyThere = $derived(!replace && sameRole.some((item) => twin(item.card)));

  const nowParts = $derived(items.map((item) => ({ role: item.role, color: item.card.hex, share: item.share })));
  const nextParts = $derived(
    hex
      ? [
          ...remaining.map((item) => ({ role: item.role, color: item.card.hex, share: item.share })),
          { role, color: hex, share: newShare },
        ]
      : [],
  );

  const result = $derived(
    lab ? tryOn(lab, remaining.map((item) => ({ id: item.id, role: item.role, lab: item.card.lab }))) : null,
  );
  const mainPairs = $derived(result ? result.pairs.filter((p) => p.kind === result.kind) : []);
  const mainRoles = $derived([...new Set(mainPairs.map((p) => ROLE_LABEL[p.role].toLowerCase()))].join("; "));

  const isProblem = (kind: string): boolean => kind === "clash" || kind === "merge";
  const hasProblem = $derived(result?.pairs.some((p) => isProblem(p.kind)) ?? false);

  /** Окно с заменами; считаем только когда оно открыто. */
  let advising = $state(false);
  const suggestions = $derived(
    advising && lab ? suggestColors(lab, remaining.map((item) => ({ id: item.id, role: item.role, lab: item.card.lab }))) : [],
  );
  /** С какими цветами комнаты сейчас конфликт: рядом с ними показываем замену. */
  const rivals = $derived(
    (result?.pairs ?? [])
      .filter((p) => isProblem(p.kind))
      .flatMap((p) => remaining.filter((item) => item.id === p.id).map((item) => item.card.hex)),
  );

  /** Подобранный цвет — расчёт, а не замер: помним это и откуда пришли. */
  let picked = $state(incoming ? `${incoming.lab.L}|${incoming.lab.a}|${incoming.lab.b}` : "");
  let original = $state<{ chosenId: string; L: string; a: string; b: string } | null>(null);
  const suggested = $derived(!chosenId && picked !== "" && picked === `${L}|${a}|${b}`);

  const codes = (option: Suggestion): string =>
    (["AnnaN", "AnnaT", "AnnaD"] as const)
      .flatMap((system) => {
        const best = findNearest(option.lab, store.palette, { system, limit: 1 })[0];
        return best ? [`${system} ${best.color.code} (ΔE ${best.deltaE.toFixed(1)})`] : [];
      })
      .join(" · ");

  function use(option: Suggestion): void {
    original ??= { chosenId, L, a, b };
    chosenId = "";
    title = "";
    L = String(option.lab.L);
    a = String(option.lab.a);
    b = String(option.lab.b);
    picked = `${L}|${a}|${b}`;
    advising = false;
    window.scrollTo(0, 0);
  }

  function restore(): void {
    if (original) ({ chosenId, L, a, b } = original);
    original = null;
    picked = "";
    window.scrollTo(0, 0);
  }

  function pickRole(next: Role): void {
    targetId = "";
    role = next;
    replace = REPLACED_BY_DEFAULT.includes(next);
  }

  function choose(ids: string[]): void {
    picking = false;
    const card = cardById(ids[0] ?? "");
    if (!card) return;
    chosenId = card.id;
    original = null;
    pickRole(guessRole(card.title, card.itemType));
  }

  function again(): void {
    shown = false;
    chosenId = "";
    original = null;
    picked = "";
    targetId = "";
    L = a = b = title = "";
    window.scrollTo(0, 0);
  }

  function show(): void {
    shown = true;
    window.scrollTo(0, 0);
  }

  const ITEM_TYPE: Record<Role, ItemType> = {
    walls: "walls", floor: "floor", ceiling: "ceiling", textile: "textile", furniture: "furniture",
    pillow: "textile", throw: "textile", rug: "textile", wardrobe: "furniture", shelf: "furniture",
    picture: "decor", lamp: "decor", vase: "decor", accent: "decor",
  };
  const MATERIAL: Record<ItemType, Material> = {
    walls: "paint", ceiling: "paint", floor: "wood", textile: "fabric", furniture: "other", decor: "other",
  };

  /** Возвращает сохранённую карточку; новую создаём из чисел один раз. */
  async function ensureCard(target?: string): Promise<StoredCard | null> {
    const now = new Date().toISOString();
    if (chosen) {
      if (!target || chosen.apartmentId === apartmentId) return chosen;
      // Товар из другой квартиры («Магазин») остаётся там, в комнату кладём копию.
      const existing = store.cards.find((c) => c.apartmentId === apartmentId && twin(c));
      if (existing) return existing;
      const copy: StoredCard = {
        ...($state.snapshot(chosen) as StoredCard),
        id: uid(),
        apartmentId,
        roomId: target,
        createdAt: now,
        updatedAt: now,
      };
      await saveCard(copy);
      return copy;
    }
    if (!lab) return null;
    const itemType = ITEM_TYPE[role];
    const card: StoredCard = {
      id: uid(),
      apartmentId,
      roomId: target,
      title: title.trim() || `${ROLE_LABEL[role]} (${suggested ? "подобранный" : "примерка"})`,
      measuredWhat: suggested ? "подобран приложением, не измерен" : "",
      itemType,
      material: MATERIAL[itemType],
      finish: "matte",
      lab: { ...manual },
      hex: labToHex(manual),
      lrv: lrvFromLab(manual),
      illuminant: typed && !typed.startsWith("по HEX") ? "unknown" : "D65",
      observer: typed?.startsWith("по HEX") ? 2 : suggested || typed ? "unknown" : 10,
      device: suggested || typed ? undefined : "ColorMeter Pro",
      origin: suggested ? "подобран приложением" : typed,
      createdAt: now,
      updatedAt: now,
    };
    await saveCard(card);
    chosenId = card.id;
    return card;
  }

  async function guard(work: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await work();
    } catch (error) {
      toast(`Не сохранилось: ${(error as Error).message}`, "warn");
    } finally {
      busy = false;
    }
  }

  const save = (): Promise<void> =>
    guard(async () => {
      if (await ensureCard()) toast("Цвет сохранён");
    });

  const keep = (): Promise<void> =>
    guard(async () => {
      confirming = false;
      // Списки берём до записи: после неё derived пересчитаются.
      const old = replaced.map((item) => item.id);
      const share = newShare;
      const target = roomId;
      const as = role;
      const card = await ensureCard(target);
      if (!card) return;
      await addRoomItems([{ roomId: target, role: as, cardId: card.id, share }]);
      for (const id of old) await deleteRoomItem(id);
      toast("Комната обновлена");
      go(`room/${target}`);
    });
</script>

<div class="screen">
  <div class="topbar">
    <button
      class="btn icon-btn"
      aria-label="Назад"
      onclick={() => (shown && !incoming ? (shown = false) : window.history.back())}
    >
      <Icon name="back" />
    </button>
    <h1>{shown && room ? `${ROLE_LABEL[role]} · ${room.name}` : "Примерить"}</h1>
  </div>

  {#if places.length === 0}
    <div class="empty">Сначала создайте комнату и добавьте в неё цвета.</div>
    <button class="btn primary block" onclick={() => go("rooms")}>К комнатам</button>
  {:else if !shown || !lab || !hex || !room}
    {#if chosen}
      <div class="card">
        <div class="row">
          <span class="swatch" style={`background:${chosen.hex}`}></span>
          <span>
            <strong>{chosen.title}</strong>
            {#if store.apartments.length > 1}
              <br /><span class="small">{store.apartments.find((x) => x.id === chosen.apartmentId)?.name}</span>
            {/if}
          </span>
          <button class="btn quiet end" onclick={() => (chosenId = "")}>Другой</button>
        </div>
      </div>
    {:else}
      <ColorInput prefix="try" bind:L bind:a bind:b bind:origin />
      <div class="hero short" style={hex ? `background:${hex}` : ""}>{hex ? "" : "Здесь появится цвет"}</div>
      {#if store.cards.length}
        <button class="btn quiet block" onclick={() => (picking = true)}>Взять из сохранённых цветов</button>
      {/if}
    {/if}

    <div class="field">
      <label for="try-room">Куда примеряем</label>
      <select id="try-room" bind:value={roomId}>
        {#each places as place (place.apartment.id)}
          <optgroup label={place.apartment.name}>
            {#each place.rooms as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
    </div>

    <div class="field">
      <span class="label">Что это</span>
      <div class="chips" role="group" aria-label="Что это">
        {#each Object.entries(ROLE_LABEL) as [key, label] (key)}
          <button aria-pressed={role === key} onclick={() => pickRole(key as Role)}>{label}</button>
        {/each}
      </div>
    </div>

    {#if sameRole.length}
      <div class="field">
        <span class="label">В комнате уже есть: {ROLE_LABEL[role].toLowerCase()}</span>
        <div class="segment" role="group" aria-label="Заменить или добавить">
          <button aria-pressed={replace} onclick={() => (replace = true)}>Заменить</button>
          <button aria-pressed={!replace} onclick={() => (replace = false)}>Добавить рядом</button>
        </div>
      </div>
    {/if}

    <button class="btn primary block" disabled={!lab || !room} onclick={show}>Показать в комнате</button>
    <p class="small" style="text-align:center">Пока вы не сохраните, ничего не изменится.</p>
  {:else}
    <div class="compare">
      <div>
        <RoomScheme parts={nowParts} uid="now" caption={false} />
        <p class="small">Сейчас</p>
      </div>
      <div>
        <RoomScheme parts={nextParts} uid="next" caption={false} />
        <p><strong>С новым</strong></p>
      </div>
    </div>

    {#if suggested}
      <div class="note">
        Этот цвет подобран приложением, а не измерен: {hex}, Lab {L} / {signed(Number(a))} / {signed(Number(b))}.
        {#if original}<button class="btn quiet" onclick={restore}>Вернуть мой цвет</button>{/if}
      </div>
    {/if}

    {#if result}
      <div class="card verdict">
        <h2 class={`kind-${result.kind}`}>{PAIR_LABEL[result.kind]}</h2>
        {#if mainPairs.length}
          <p>С чем: {mainRoles}. Почему: {mainPairs[0]?.reason}.</p>
        {:else}
          <p>Ничего не спорит и не сливается.</p>
        {/if}
        {#if hasProblem}
          <button class="btn block" onclick={() => (advising = true)}>Подобрать замену</button>
        {/if}
      </div>

      <div class="card">
        {#each result.pairs as pair (pair.id)}
          {@const other = remaining.find((item) => item.id === pair.id)}
          <svelte:element
            this={isProblem(pair.kind) ? "button" : "div"}
            class="pair"
            role={isProblem(pair.kind) ? "button" : undefined}
            onclick={isProblem(pair.kind) ? () => (advising = true) : undefined}
          >
            <span class="duo" aria-hidden="true">
              <i style={`background:${hex}`}></i><i style={`background:${other?.card.hex ?? "#ccc"}`}></i>
            </span>
            <span>
              <strong class={`kind-${pair.kind}`}>{PAIR_LABEL[pair.kind]}</strong> · {ROLE_LABEL[pair.role].toLowerCase()}<br />
              <span class="small">{pair.reason}{other ? ` — ${other.card.title}` : ""}</span>
              {#if isProblem(pair.kind)}<span class="more">Чем заменить</span>{/if}
            </span>
          </svelte:element>
        {/each}
        <p class="small">Подсказки по простым правилам. Фактуру, рисунок и освещение они не учитывают.</p>
      </div>
    {:else}
      <p class="note">В комнате пока не с чем сравнить: добавьте в неё стены, пол, мебель.</p>
    {/if}

    {#if !chosen}
      <div class="field">
        <label for="try-title">Название, если будете сохранять</label>
        <input id="try-title" bind:value={title} placeholder={`${ROLE_LABEL[role]} (${suggested ? "подобранный" : "примерка"})`} autocomplete="off" />
      </div>
    {/if}

    <button class="btn primary block" onclick={again}>Примерить другой цвет</button>
    <div class="cols2">
      <button class="btn" disabled={Boolean(chosen) || busy} onclick={save}>
        {chosen ? "Цвет сохранён" : "Сохранить цвет"}
      </button>
      <button
        class="btn"
        disabled={alreadyThere || busy}
        onclick={() => (replaced.length ? (confirming = true) : keep())}
      >
        {alreadyThere ? "Уже в комнате" : replaced.length ? "Заменить в комнате" : "Оставить в комнате"}
      </button>
    </div>
  {/if}
</div>

{#if advising && shown}
  <div class="overlay" role="presentation" onclick={() => (advising = false)}>
    <div
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Чем заменить"
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => event.key === "Escape" && (advising = false)}
    >
      <h2>Чем заменить: {ROLE_LABEL[role].toLowerCase()}</h2>
      <p class="small">Слева вариант, справа то, с чем сейчас конфликт.</p>
      {#each suggestions as option, index (index)}
        {@const palette = codes(option)}
        <div class="option">
          <span class="duo" aria-hidden="true">
            <i style={`background:${labToHex(option.lab)}`}></i>
            {#each rivals as rival, i (i)}<i style={`background:${rival}`}></i>{/each}
          </span>
          <p><strong>{option.change.charAt(0).toUpperCase() + option.change.slice(1)}</strong></p>
          <p class="small break">
            {labToHex(option.lab)} · Lab {option.lab.L} / {signed(option.lab.a)} / {signed(option.lab.b)}
            {#if palette}<br />{palette}{/if}
            {#if option.problems}<br />Убирает не все конфликты.{/if}
          </p>
          <button class="btn" onclick={() => use(option)}>Примерить этот</button>
        </div>
      {:else}
        <p class="muted">Близкой замены по этим правилам не нашлось. Попробуйте другой предмет или цвет.</p>
      {/each}
      <button class="btn quiet" onclick={() => (advising = false)}>Закрыть</button>
    </div>
  </div>
{/if}

{#if picking}
  <CardPicker
    cards={store.cards}
    groups={store.apartments}
    startGroup={store.currentApartmentId}
    {roomId}
    roomName={room?.name ?? ""}
    used={[]}
    single
    onadd={choose}
    onclose={() => (picking = false)}
  />
{/if}

<Modal
  open={confirming}
  title="Заменить в комнате?"
  text={`Из комнаты уберётся: ${replaced.map((item) => item.card.title).join(", ")}. Карточки цветов останутся.`}
  confirmText="Заменить"
  onconfirm={keep}
  oncancel={() => (confirming = false)}
/>
