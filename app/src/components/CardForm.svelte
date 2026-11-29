<script lang="ts">
  import {
    findNearest,
    getPhotos,
    inGamut,
    labToHex,
    labToLch,
    lrvFromLab,
    makeCover,
    sameLab,
    withPhotos,
    type Photo,
  } from "@palette/core";
  import Icon from "./Icon.svelte";
  import type { Finish, ItemType, Material } from "@palette/core";
  import ColorInput from "./ColorInput.svelte";
  import type { Origin } from "../lib/origin";
  import { addRoom, go, roomItemsElsewhere, roomsOf, saveCard, store } from "../lib/state.svelte";
  import { uid, type StoredCard } from "../lib/db";
  import { toast } from "../lib/toast.svelte";
  import { FINISH_LABEL, ITEM_LABEL, MATERIAL_LABEL, SYSTEM_LABEL } from "../lib/format";
  import { readPhoto } from "../lib/image";

  interface Props {
    /** Редактируемая карточка. */
    card?: StoredCard;
    /** «Ещё замер»: переносим описание предмета, но не числа и не фото. */
    from?: StoredCard;
  }

  let { card, from }: Props = $props();

  const base = card ?? from;
  let apartmentId = $state(base?.apartmentId ?? store.currentApartmentId);

  let L = $state(card ? String(card.lab.L) : "");
  let a = $state(card ? String(card.lab.a) : "");
  let b = $state(card ? String(card.lab.b) : "");
  let origin = $state<Origin | null>(
    card?.origin ? { text: card.origin, key: `${card.lab.L}|${card.lab.a}|${card.lab.b}` } : null,
  );
  const typed = $derived(origin && origin.key === `${L}|${a}|${b}` ? origin.text : undefined);
  let title = $state(base?.title ?? "");
  let measuredWhat = $state(base?.measuredWhat ?? "");
  let itemType = $state<ItemType>(base?.itemType ?? "walls");
  let material = $state<Material>(base?.material ?? "paint");
  let finish = $state<Finish>(base?.finish ?? "matte");
  let roomId = $state(base?.roomId ?? "");
  let newRoom = $state("");
  // raw: список заменяется целиком, реактивная обёртка не нужна.
  let photos = $state.raw<Photo[]>(card ? getPhotos(card) : []);
  let illuminant = $state((base?.origin ? undefined : base?.illuminant) ?? "D65");
  let observer = $state<2 | 10 | "unknown">((base?.origin ? undefined : base?.observer) ?? 10);
  let device = $state(base && !base.origin ? (base.device ?? "") : "ColorMeter Pro");
  let saving = $state(false);

  const NEW_ROOM = "__new__";
  const rooms = $derived(roomsOf(apartmentId));
  const leaves = $derived(card ? roomItemsElsewhere(card.id, apartmentId).length : 0);

  const num = (value: string): number => (value.trim() === "" ? NaN : Number(value.replace(",", ".")));
  const lab = $derived({ L: num(L), a: num(a), b: num(b) });
  const complete = $derived(L.trim() !== "" && a.trim() !== "" && b.trim() !== "");
  const valid = $derived(
    [lab.L, lab.a, lab.b].every(Number.isFinite) &&
      lab.L >= 0 &&
      lab.L <= 100 &&
      Math.abs(lab.a) <= 128 &&
      Math.abs(lab.b) <= 128,
  );

  const hex = $derived(valid ? labToHex(lab) : null);
  const lch = $derived(valid ? labToLch(lab) : null);

  const matches = $derived(
    valid
      ? (["AnnaN", "AnnaT", "AnnaD"] as const).flatMap((system) => {
          const best = findNearest(lab, store.palette, { system, limit: 1 })[0];
          return best ? [{ system, code: best.color.code, deltaE: best.deltaE }] : [];
        })
      : [],
  );

  async function onPhoto(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    try {
      for (const file of files) {
        const src = await readPhoto(file);
        photos = [...photos, { src }];
      }
    } catch (error) {
      toast((error as Error).message, "warn");
    }
  }

  async function save(): Promise<void> {
    if (!valid || saving) return;
    saving = true;
    try {
      let targetRoom = roomId === NEW_ROOM ? "" : roomId;
      if (roomId === NEW_ROOM && newRoom.trim()) {
        targetRoom = (await addRoom(apartmentId, newRoom.trim())).id;
      }
      const now = new Date().toISOString();
      const draft: StoredCard = {
        id: card?.id ?? uid(),
        apartmentId,
        roomId: targetRoom || undefined,
        title: title.trim() || "Без названия",
        measuredWhat: measuredWhat.trim(),
        itemType,
        material,
        finish,
        lab,
        hex: labToHex(lab),
        lrv: lrvFromLab(lab),
        // Не замер: прибор и условия не приписываем. HEX по определению D65/2°.
        illuminant: typed ? (typed.startsWith("по HEX") ? "D65" : "unknown") : illuminant,
        observer: typed ? (typed.startsWith("по HEX") ? 2 : "unknown") : observer,
        device: typed ? undefined : device.trim() || undefined,
        origin: typed,
        note: card?.note,
        // Спектр и происхождение верны, только пока числа не меняли.
        ...(card && sameLab(card.lab, lab) ? { source: card.source, spectrum: card.spectrum && $state.snapshot(card.spectrum) } : {}),
        favorite: card?.favorite,
        createdAt: card?.createdAt ?? now,
        updatedAt: now,
      };
      const next = withPhotos(draft, photos);
      await saveCard(next);
      store.currentApartmentId = apartmentId;
      toast(card ? "Изменения сохранены" : "Карточка создана");
      go(`card/${next.id}`);
    } catch (error) {
      toast(`Не сохранилось: ${(error as Error).message}`, "warn");
      saving = false;
    }
  }
</script>

<ColorInput prefix="lab" bind:L bind:a bind:b bind:origin />

<div class="hero short" style={hex ? `background:${hex}` : ""}>
  {#if !hex}Здесь появится цвет{/if}
</div>

{#if hex && lch}
  <p class="muted">
    HEX {hex} · LCh {lch.L.toFixed(1)} / {lch.C.toFixed(1)} / {Math.round(lch.h)}° · LRV {Math.round(lrvFromLab(lab))}
  </p>
  {#if !inGamut(lab)}
    <p class="note warn">Экран не может показать этот цвет точно — HEX приблизительный.</p>
  {/if}
  {#if matches.length}
    <p class="muted break">
      {#each matches as match (match.system)}
        {SYSTEM_LABEL[match.system]}: {match.code} (ΔE {match.deltaE.toFixed(1)})<br />
      {/each}
    </p>
  {/if}
{:else if complete}
  <p class="note risk">Проверьте числа: L от 0 до 100, a и b от −128 до 128.</p>
{/if}

<div class="field">
  <label for="title">Название цвета</label>
  <input id="title" bind:value={title} placeholder="Тёплый беж" autocomplete="off" />
</div>

<div class="field">
  <label for="what">Что измерено</label>
  <input id="what" bind:value={measuredWhat} placeholder="Стена в гостиной, у окна" autocomplete="off" />
</div>

{#if store.apartments.length > 1}
  <div class="field">
    <label for="apartment">Квартира</label>
    <select id="apartment" bind:value={apartmentId} onchange={() => (roomId = "")}>
      {#each store.apartments as apartment (apartment.id)}
        <option value={apartment.id}>{apartment.name}</option>
      {/each}
    </select>
  </div>
  {#if leaves}
    <p class="note warn">Из комнат прежней квартиры этот цвет уберётся.</p>
  {/if}
{/if}

<div class="field">
  <label for="room">Комната</label>
  <select id="room" bind:value={roomId}>
    <option value="">Без комнаты</option>
    {#each rooms as room (room.id)}
      <option value={room.id}>{room.name}</option>
    {/each}
    <option value={NEW_ROOM}>Новая комната…</option>
  </select>
</div>

{#if roomId === NEW_ROOM}
  <div class="field">
    <label for="newroom">Название новой комнаты</label>
    <input id="newroom" bind:value={newRoom} placeholder="Спальня" autocomplete="off" />
  </div>
{/if}

<div class="field">
  <span class="label">Фото</span>
  {#if photos.length}
    <div class="thumbs">
      {#each photos as item, index (index)}
        <figure>
          <div class="frame">
            <img src={item.src} alt={`Фото ${index + 1}`} />
            <button class="remove" type="button" aria-label={`Убрать фото ${index + 1}`} onclick={() => (photos = photos.filter((_, i) => i !== index))}>
              <Icon name="close" size={16} />
            </button>
          </div>
          {#if index === 0}
            <figcaption>На карточке</figcaption>
          {:else}
            <button class="cover" type="button" onclick={() => (photos = makeCover(photos, index))}>На карточку</button>
          {/if}
        </figure>
      {/each}
    </div>
  {/if}
  <div class="cols2">
    <label class="btn file-btn">
      <Icon name="camera" />Снять
      <input type="file" accept="image/*" capture="environment" onchange={onPhoto} />
    </label>
    <label class="btn file-btn">
      <Icon name="image" />Из галереи
      <input type="file" accept="image/*" multiple onchange={onPhoto} />
    </label>
  </div>
</div>

<div class="field">
  <label for="item">Предмет</label>
  <select id="item" bind:value={itemType}>
    {#each Object.entries(ITEM_LABEL) as [key, label] (key)}
      <option value={key}>{label}</option>
    {/each}
  </select>
</div>

<div class="cols2">
  <div class="field">
    <label for="material">Материал</label>
    <select id="material" bind:value={material}>
      {#each Object.entries(MATERIAL_LABEL) as [key, label] (key)}
        <option value={key}>{label}</option>
      {/each}
    </select>
  </div>
  <div class="field">
    <label for="finish">Блеск</label>
    <select id="finish" bind:value={finish}>
      {#each Object.entries(FINISH_LABEL) as [key, label] (key)}
        <option value={key}>{label}</option>
      {/each}
    </select>
  </div>
</div>

{#if !typed}
<details>
  <summary>Условия измерения: {illuminant === "unknown" ? "?" : illuminant} / {observer === "unknown" ? "?" : `${observer}°`}</summary>
  <div class="stack">
    <div class="cols2">
      <div class="field">
        <label for="illum">Освещение</label>
        <select id="illum" bind:value={illuminant}>
          <option value="D65">D65</option>
          <option value="D50">D50</option>
          <option value="unknown">Неизвестно</option>
        </select>
      </div>
      <div class="field">
        <label for="obs">Наблюдатель</label>
        <select id="obs" bind:value={observer}>
          <option value={10}>10°</option>
          <option value={2}>2°</option>
          <option value="unknown">Неизвестно</option>
        </select>
      </div>
    </div>
    <div class="field">
      <label for="device">Прибор</label>
      <input id="device" bind:value={device} autocomplete="off" />
    </div>
  </div>
</details>
{/if}

<button class="btn primary block" disabled={!valid || saving} onclick={save}>
  {card ? "Сохранить изменения" : "Сохранить карточку"}
</button>
