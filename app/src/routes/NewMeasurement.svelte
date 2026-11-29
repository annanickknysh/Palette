<script lang="ts">
  import { onMount } from "svelte";
  import { findNearest, inGamut, labToHex, labToLch, lrvFromLab } from "@palette/core";
  import { addRoom, go, roomsOf, saveCard, store } from "../lib/state.svelte";
  import { uid } from "../lib/db";

  let L = $state("62.3");
  let a = $state("12.1");
  let b = $state("18.4");
  let title = $state("");
  let measuredWhat = $state("");
  let itemType = $state("walls");
  let material = $state("paint");
  let finish = $state("matte");
  let roomId = $state("");
  let newRoom = $state("");
  let photo = $state<string | undefined>(undefined);
  let illuminant = $state<"D65" | "D50" | "unknown">("D65");
  let observer = $state<2 | 10 | "unknown">(10);

  const num = (v: string): number => Number(v.replace(",", ".").trim());

  const lab = $derived({ L: num(L), a: num(a), b: num(b) });
  const valid = $derived(
    Number.isFinite(lab.L) && Number.isFinite(lab.a) && Number.isFinite(lab.b) &&
      lab.L >= 0 && lab.L <= 100 && Math.abs(lab.a) <= 128 && Math.abs(lab.b) <= 128,
  );
  const hex = $derived(valid ? labToHex(lab) : "#cccccc");
  const gamut = $derived(valid ? inGamut(lab) : true);
  const lch = $derived(valid ? labToLch(lab) : { L: 0, C: 0, h: 0 });
  const lrv = $derived(valid ? lrvFromLab(lab) : 0);

  const rooms = $derived(roomsOf(store.currentApartmentId));

  const matches = $derived(
    valid
      ? (["AnnaN", "AnnaT", "AnnaD"] as const).map((system) => ({
          system,
          best: findNearest(lab, store.palette, { system, limit: 1 })[0],
        }))
      : [],
  );

  const TYPE_LABEL: Record<string, string> = {
    walls: "Стены",
    floor: "Пол",
    ceiling: "Потолок",
    furniture: "Мебель",
    textile: "Текстиль",
    decor: "Декор",
  };

  onMount(() => {
    if (rooms.length) roomId = rooms[0]!.id;
  });

  async function onPhoto(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      photo = String(reader.result);
    };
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
    const card = {
      id: uid(),
      apartmentId: store.currentApartmentId,
      roomId: targetRoom || undefined,
      title: title.trim() || "Без названия",
      measuredWhat: measuredWhat.trim(),
      itemType: itemType as never,
      material: material as never,
      finish: finish as never,
      lab,
      hex: labToHex(lab),
      lrv,
      illuminant,
      observer,
      photo,
      createdAt: now,
      updatedAt: now,
    };
    await saveCard(card);
    go(`card/${card.id}`);
  }
</script>

<div class="screen">
  <div class="topbar">
    <button class="back" aria-label="Назад" onclick={() => go("colors")}>←</button>
    <h1>Новый замер</h1>
  </div>

  <div class="swatch big" style={`background:${hex}`}></div>

  <div class="row" style="margin-top:16px">
    <div class="field">
      <label for="L">L</label>
      <input id="L" inputmode="decimal" bind:value={L} />
    </div>
    <div class="field">
      <label for="a">a</label>
      <input id="a" inputmode="decimal" bind:value={a} />
    </div>
    <div class="field">
      <label for="b">b</label>
      <input id="b" inputmode="decimal" bind:value={b} />
    </div>
  </div>

  <p class="muted">
    {valid ? `HEX ${hex} · LCh ${lch.L.toFixed(1)} · ${lch.C.toFixed(1)} · ${Math.round(lch.h)}° · LRV ${Math.round(lrv)}` : "Проверьте числа: L от 0 до 100, a и b в пределах ±128"}
    {#if valid && !gamut}<br /><strong style="color:var(--warn)">Цвет вне экранного диапазона sRGB — HEX приблизительный.</strong>{/if}
  </p>

  <div class="row" style="margin:16px 0">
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

  {#if valid}
    <div class="card">
      <h2 style="margin-bottom:8px">Ближайшие</h2>
      {#each matches as match (match.system)}
        <div style="display:flex;justify-content:space-between;padding:4px 0">
          <span>{match.system}</span>
          {#if match.best}
            <span>{match.best.color.code} · ΔE {match.best.deltaE.toFixed(2)}</span>
          {:else}
            <span class="muted">нет в справочнике</span>
          {/if}
        </div>
      {/each}
      <p class="muted" style="margin-top:8px">ΔE меньше 2 — отличие едва заметно.</p>
    </div>
  {/if}

  <div class="field">
    <label for="title">Название цвета</label>
    <input id="title" bind:value={title} placeholder="Тёплый беж" />
  </div>

  <div class="field">
    <label for="what">Что измерено</label>
    <input id="what" bind:value={measuredWhat} placeholder="Стена в гостиной, у окна" />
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
    <input id="newroom" bind:value={newRoom} placeholder="Спальня" />
  </div>

  <div class="field">
    <div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:0.04em">Предмет</div>
    <div class="chips">
      {#each Object.entries(TYPE_LABEL) as [key, label] (key)}
        <button class="chip" aria-pressed={itemType === key} onclick={() => (itemType = key)}>
          {label}
        </button>
      {/each}
    </div>
  </div>

  <div class="row">
    <div class="field">
      <label for="material">Материал</label>
      <select id="material" bind:value={material}>
        <option value="paint">Краска</option>
        <option value="wood">Дерево</option>
        <option value="fabric">Ткань</option>
        <option value="ceramic">Керамика</option>
      </select>
    </div>
    <div class="field">
      <label for="finish">Блеск</label>
      <select id="finish" bind:value={finish}>
        <option value="matte">Матовый</option>
        <option value="semi-matte">Полуматовый</option>
        <option value="glossy">Глянцевый</option>
      </select>
    </div>
  </div>

  <div class="field">
    <label for="photo">Фото</label>
    <input id="photo" type="file" accept="image/*" onchange={onPhoto} />
  </div>

  {#if photo}
    <img class="photo" src={photo} alt="Фото замера" />
  {/if}

  <button class="primary" disabled={!valid} onclick={save} style="margin-top:8px">
    Сохранить
  </button>
</div>
