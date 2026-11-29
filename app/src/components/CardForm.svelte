<script lang="ts">
  import { findNearest, inGamut, labToHex, labToLch, lrvFromLab } from "@palette/core";
  import type { Finish, ItemType, Material } from "@palette/core";
  import NumberInput from "./NumberInput.svelte";
  import { addRoom, go, roomsOf, saveCard, store } from "../lib/state.svelte";
  import { uid, type StoredCard } from "../lib/db";
  import { toast } from "../lib/toast.svelte";
  import { FINISH_LABEL, ITEM_LABEL, MATERIAL_LABEL } from "../lib/format";

  interface Props {
    card?: StoredCard;
  }

  let { card }: Props = $props();

  const editing = $derived(Boolean(card));

  let L = $state(card ? String(card.lab.L) : "");
  let a = $state(card ? String(card.lab.a) : "");
  let b = $state(card ? String(card.lab.b) : "");
  let title = $state(card?.title ?? "");
  let measuredWhat = $state(card?.measuredWhat ?? "");
  let itemType = $state<ItemType>(card?.itemType ?? "walls");
  let material = $state<Material>(card?.material ?? "paint");
  let finish = $state<Finish>(card?.finish ?? "matte");
  let roomId = $state(card?.roomId ?? "");
  let newRoom = $state("");
  let photo = $state<string | undefined>(card?.photo);
  let illuminant = $state(card?.illuminant ?? "D65");
  let observer = $state<2 | 10 | "unknown">(card?.observer ?? 10);

  const rooms = $derived(roomsOf(store.currentApartmentId));

  const num = (value: string): number => Number(value.replace(",", ".").trim());
  const lab = $derived({ L: num(L), a: num(a), b: num(b) });
  const complete = $derived(L.trim() !== "" && a.trim() !== "" && b.trim() !== "");
  const valid = $derived(
    complete &&
      [lab.L, lab.a, lab.b].every(Number.isFinite) &&
      lab.L >= 0 &&
      lab.L <= 100 &&
      Math.abs(lab.a) <= 128 &&
      Math.abs(lab.b) <= 128,
  );

  const hex = $derived(valid ? labToHex(lab) : null);
  const lch = $derived(valid ? labToLch(lab) : null);
  const lrv = $derived(valid ? lrvFromLab(lab) : 0);
  const gamut = $derived(valid ? inGamut(lab) : true);

  const matches = $derived.by(() => {
    if (!valid) return [] as Array<{ system: string; code: string; deltaE: number }>;
    const out: Array<{ system: string; code: string; deltaE: number }> = [];
    for (const system of ["AnnaN", "AnnaT", "AnnaD"] as const) {
      const best = findNearest(lab, store.palette, { system, limit: 1 })[0];
      if (best) out.push({ system, code: best.color.code, deltaE: best.deltaE });
    }
    return out;
  });

  function setItem(key: string): void { itemType = key as ItemType; }
  function setMaterial(key: string): void { material = key as Material; }
  function setFinish(key: string): void { finish = key as Finish; }

  async function onPhoto(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => (photo = String(reader.result));
    reader.readAsDataURL(file);
  }

  async function save(): Promise<void> {
    if (!valid) return;
    let targetRoom = roomId;
    if (newRoom.trim()) {
      const created = await addRoom(store.currentApartmentId, newRoom.trim());
      targetRoom = created.id;
    }
    const now = new Date().toISOString();
    const next: StoredCard = {
      id: card?.id ?? uid(),
      apartmentId: card?.apartmentId ?? store.currentApartmentId,
      roomId: targetRoom || undefined,
      title: title.trim() || "Без названия",
      measuredWhat: measuredWhat.trim(),
      itemType,
      material,
      finish,
      lab,
      hex: labToHex(lab),
      lrv,
      illuminant,
      observer,
      photo,
      favorite: card?.favorite,
      createdAt: card?.createdAt ?? now,
      updatedAt: now,
    };
    await saveCard(next);
    toast(editing ? "Изменения сохранены" : "Карточка создана");
    go(`card/${next.id}`);
  }
</script>

{#if rooms.length === 0 && !newRoom}
  <div class="notice">
    Пока нет ни одной комнаты — карточку можно сохранить и без неё, а комнату
    добавить позже на вкладке «Комнаты».
  </div>
{/if}

<div class="preview" style={`background:${hex ?? "#eee"}`}>
  {#if !hex}<span class="preview-empty">Введите L, a, b</span>{/if}
</div>

{#if valid && lch}
  <div class="metrics">
    <div><span>HEX</span><strong>{hex}</strong></div>
    <div><span>LCh</span><strong>{lch.L.toFixed(1)} · {lch.C.toFixed(1)} · {Math.round(lch.h)}°</strong></div>
    <div><span>LRV</span><strong>{Math.round(lrv)}</strong></div>
  </div>
  {#if !gamut}
    <p class="callout warn">Цвет вне диапазона sRGB — HEX приблизительный.</p>
  {/if}
{:else if complete}
  <p class="callout risk">Проверьте числа: L от 0 до 100, a и b в пределах ±128.</p>
{/if}

<div class="row" style="margin-top:16px">
  <NumberInput id="lab-L" label="L" bind:value={L} />
  <NumberInput id="lab-a" label="a" bind:value={a} allowSign />
  <NumberInput id="lab-b" label="b" bind:value={b} allowSign />
</div>

{#if matches.length}
  <div class="card">
    <div class="card-title">Ближайшие в справочнике</div>
    {#each matches as match (match.system)}
      <div class="match-row">
        <span>{match.system}</span>
        <span>{match.code} · ΔE {match.deltaE.toFixed(2)}</span>
      </div>
    {/each}
  </div>
{:else if valid}
  <p class="callout">
    В справочнике пока нет цветов — подбор появится, когда добавите палитру.
    Это можно сделать на вкладке «Данные».
  </p>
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
  </select>
</div>

<div class="field">
  <label for="newroom">Или новая комната</label>
  <input id="newroom" bind:value={newRoom} placeholder="Спальня" autocomplete="off" />
</div>

<div class="field">
  <span class="label">Предмет</span>
  <div class="chips">
    {#each Object.entries(ITEM_LABEL) as [key, label] (key)}
      <button
        type="button"
        class="chip"
        aria-pressed={itemType === key}
        onclick={() => setItem(key)}
      >{label}</button>
    {/each}
  </div>
</div>

<div class="row">
  <div class="field">
    <label for="material">Материал</label>
    <select id="material" value={material} onchange={(event) => setMaterial(event.currentTarget.value)}>
      {#each Object.entries(MATERIAL_LABEL) as [key, label] (key)}
        <option value={key}>{label}</option>
      {/each}
    </select>
  </div>
  <div class="field">
    <label for="finish">Блеск</label>
    <select id="finish" value={finish} onchange={(event) => setFinish(event.currentTarget.value)}>
      {#each Object.entries(FINISH_LABEL) as [key, label] (key)}
        <option value={key}>{label}</option>
      {/each}
    </select>
  </div>
</div>

<details class="advanced">
  <summary>Условия измерения</summary>
  <div class="row" style="margin-top:12px">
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
</details>

<div class="field" style="margin-top:16px">
  <label for="photo">Фото</label>
  <input id="photo" type="file" accept="image/*" onchange={onPhoto} />
</div>

{#if photo}
  <div class="photo-block">
    <img class="photo" src={photo} alt="Фото замера" />
    <button class="link" type="button" onclick={() => (photo = undefined)}>Убрать фото</button>
  </div>
{/if}

<button class="primary" disabled={!valid} onclick={save} style="margin-top:20px">
  {editing ? "Сохранить изменения" : "Сохранить карточку"}
</button>
