<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import {
    deltaE2000,
    findNearest,
    getPhotos,
    inGamut,
    labToHex,
    labToLch,
    makeCover,
    qualityText,
    withPhotos,
  } from "@palette/core";
  import ColorPhoto from "../components/ColorPhoto.svelte";
  import Modal from "../components/Modal.svelte";
  import { cardById, deleteCard, go, roomItemsElsewhere, roomsOf, saveCard, store } from "../lib/state.svelte";
  import { readPhoto } from "../lib/image";
  import { toast } from "../lib/toast.svelte";
  import { FINISH_LABEL, ITEM_LABEL, MATERIAL_LABEL, SYSTEM_LABEL, formatDate, signed } from "../lib/format";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
  const rooms = $derived(card ? roomsOf(card.apartmentId) : []);
  const room = $derived(rooms.find((r) => r.id === card?.roomId));
  const lch = $derived(card ? labToLch(card.lab) : null);
  let confirmOpen = $state(false);
  let targetRoom = $state(cardById(id)?.roomId ?? "");

  const photos = $derived(card ? getPhotos(card) : []);
  const apartment = $derived(store.apartments.find((a) => a.id === card?.apartmentId));

  let moving = $state(false);
  let toApartment = $state("");
  let toRoom = $state("");
  const leaves = $derived(card && toApartment ? roomItemsElsewhere(card.id, toApartment).length : 0);

  function openMove(): void {
    if (!card) return;
    toApartment = card.apartmentId;
    toRoom = card.roomId ?? "";
    moving = true;
  }

  async function move(): Promise<void> {
    if (!card) return;
    moving = false;
    targetRoom = toRoom;
    await saveCard({ ...card, apartmentId: toApartment, roomId: toRoom || undefined, updatedAt: new Date().toISOString() });
    store.currentApartmentId = toApartment;
    toast("Карточка перенесена");
  }

  async function setPhotos(next: ReturnType<typeof getPhotos>): Promise<void> {
    if (!card) return;
    try {
      await saveCard({ ...withPhotos(card, next), updatedAt: new Date().toISOString() });
    } catch (error) {
      toast(`Не сохранилось: ${(error as Error).message}`, "warn");
    }
  }

  async function addPhotos(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    try {
      const added = [];
      for (const file of files) added.push({ src: await readPhoto(file) });
      await setPhotos([...photos, ...added]);
    } catch (error) {
      toast((error as Error).message, "warn");
    }
  }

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
      <button class="btn icon-btn" aria-label="Назад" onclick={() => go("colors")}><Icon name="back" /></button>
      <h1>{card.title}</h1>
      <button class="btn icon-btn" aria-label="Изменить" onclick={() => go(`card/${card.id}/edit`)}><Icon name="edit" /></button>
    </div>

    <div class="hero-swap">
      <ColorPhoto color={card.hex} photo={card.photo} label={card.title} />
    </div>

    <p class="muted break">
      {card.measuredWhat || "Место не указано"}<br />
      {ITEM_LABEL[card.itemType]}, {MATERIAL_LABEL[card.material].toLowerCase()}, {FINISH_LABEL[card.finish].toLowerCase()}
    </p>

    <button class="place" onclick={openMove}>
      <span>{apartment?.name ?? "Квартира"} · {room?.name ?? "без комнаты"}</span>
      <span class="small">Перенести</span>
    </button>

    <div class="card">
      <dl class="values">
        <div><dt>HEX</dt><dd>{card.hex}</dd></div>
        <div><dt>LRV (расчётный)</dt><dd>{Math.round(card.lrv)}</dd></div>
        <div class="wide"><dt>Lab с прибора</dt><dd>{card.lab.L.toFixed(1)} / {signed(card.lab.a)} / {signed(card.lab.b)}</dd></div>
        <div class="wide"><dt>LCh</dt><dd>{lch.L.toFixed(1)} / {lch.C.toFixed(1)} / {Math.round(lch.h)}°</dd></div>
      </dl>
      <p class="small">
        Замер: {card.illuminant === "unknown" ? "освещение неизвестно" : card.illuminant},
        {card.observer === "unknown" ? "наблюдатель неизвестен" : `${card.observer}°`},
        {card.device || "прибор неизвестен"}, {card.source === "device-import" ? "загружен из файла " : ""}{formatDate(card.createdAt)}.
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
      {#each photos as photo, index (index)}
        <div class="shot">
          <img class="photo" src={photo.src} alt={`Фото ${index + 1}`} loading="lazy" />
          <div class="cols2">
            <button class="btn" onclick={() => go(`pipette/${card.id}/${index}`)}><Icon name="drop" size={18} />Пипетка</button>
            {#if index === 0}
              <span class="small" style="align-self:center;text-align:center">{photos.length > 1 ? "На карточке" : ""}</span>
            {:else}
              <button class="btn quiet" onclick={() => setPhotos(makeCover(photos, index))}>На карточку</button>
            {/if}
          </div>
        </div>
      {/each}
      <label class="btn block file-btn">
        <Icon name="plus" size={18} />Добавить фото
        <input type="file" accept="image/*" multiple onchange={addPhotos} />
      </label>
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

  {#if moving}
    <div class="overlay">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Перенести карточку">
        <h2>Перенести карточку</h2>
        <div class="field">
          <label for="to-apartment">Квартира</label>
          <select id="to-apartment" bind:value={toApartment} onchange={() => (toRoom = "")}>
            {#each store.apartments as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>
        <div class="field">
          <label for="to-room">Комната</label>
          <select id="to-room" bind:value={toRoom}>
            <option value="">Без комнаты</option>
            {#each roomsOf(toApartment) as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>
        {#if store.apartments.length < 2}
          <p class="small">Другую квартиру или дачу можно добавить на вкладке «Комнаты».</p>
        {/if}
        {#if leaves}
          <p class="note warn">Из комнат прежней квартиры этот цвет уберётся.</p>
        {/if}
        <div class="cols2">
          <button class="btn" onclick={() => (moving = false)}>Отмена</button>
          <button class="btn primary" onclick={move}>Перенести</button>
        </div>
      </div>
    </div>
  {/if}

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
