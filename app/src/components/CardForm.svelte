<script lang="ts">
  import { findNearest, inGamut, labToHex, labToLch, lrvFromLab } from "@palette/core";
  import type { Finish, ItemType, Material } from "@palette/core";
  import NumberInput from "./NumberInput.svelte";
  import { addRoom, go, roomsOf, saveCard, store } from "../lib/state.svelte";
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
  const apartmentId = base?.apartmentId ?? store.currentApartmentId;

  let L = $state(card ? String(card.lab.L) : "");
  let a = $state(card ? String(card.lab.a) : "");
  let b = $state(card ? String(card.lab.b) : "");
  let title = $state(base?.title ?? "");
  let measuredWhat = $state(base?.measuredWhat ?? "");
  let itemType = $state<ItemType>(base?.itemType ?? "walls");
  let material = $state<Material>(base?.material ?? "paint");
  let finish = $state<Finish>(base?.finish ?? "matte");
  let roomId = $state(base?.roomId ?? "");
  let newRoom = $state("");
  let photo = $state<string | undefined>(card?.photo);
  let photoOriginal = $state<string | undefined>(card?.photoOriginal);
  let illuminant = $state(base?.illuminant ?? "D65");
  let observer = $state<2 | 10 | "unknown">(base?.observer ?? 10);
  let device = $state(base ? (base.device ?? "") : "ColorMeter Pro");
  let saving = $state(false);

  const NEW_ROOM = "__new__";
  const rooms = $derived(roomsOf(apartmentId));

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
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      photo = await readPhoto(file);
      photoOriginal = undefined;
    } catch (error) {
      toast((error as Error).message, "warn");
    }
  }

  function removePhoto(): void {
    photo = undefined;
    photoOriginal = undefined;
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
      const next: StoredCard = {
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
        illuminant,
        observer,
        device: device.trim() || undefined,
        note: card?.note,
        photo,
        photoOriginal,
        favorite: card?.favorite,
        createdAt: card?.createdAt ?? now,
        updatedAt: now,
      };
      await saveCard(next);
      toast(card ? "Изменения сохранены" : "Карточка создана");
      go(`card/${next.id}`);
    } catch (error) {
      toast(`Не сохранилось: ${(error as Error).message}`, "warn");
      saving = false;
    }
  }
</script>

<div class="cols3">
  <NumberInput id="lab-L" label="L" bind:value={L} />
  <NumberInput id="lab-a" label="a" bind:value={a} allowSign />
  <NumberInput id="lab-b" label="b" bind:value={b} allowSign />
</div>

<div class="hero short" style={hex ? `background:${hex}` : ""}>
  {#if !hex}Введите L, a, b{/if}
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
  {#if photo}
    <img class="photo" src={photo} alt="Фото замера" />
  {/if}
  <div class={photo ? "cols2" : "stack"}>
    <label class="btn block file-btn">
      {photo ? "Заменить" : "Снять или выбрать фото"}
      <input type="file" accept="image/*" onchange={onPhoto} />
    </label>
    {#if photo}
      <button class="btn" type="button" onclick={removePhoto}>Убрать</button>
    {/if}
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

<button class="btn primary block" disabled={!valid || saving} onclick={save}>
  {card ? "Сохранить изменения" : "Сохранить карточку"}
</button>
