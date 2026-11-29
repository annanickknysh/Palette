<script lang="ts">
  import {
    guessKind,
    labToHex,
    lrvFromLab,
    parseDeviceCsv,
    sameLab,
    type ItemType,
    type Lab,
    type Material,
    type Spectrum,
  } from "@palette/core";
  import Icon from "../components/Icon.svelte";
  import { putAll, uid, type StoredCard } from "../lib/db";
  import { addRoom, go, markChanged, reload, roomsOf, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { ITEM_LABEL, MATERIAL_LABEL, plural } from "../lib/format";

  interface Row {
    line: number;
    take: boolean;
    known: boolean;
    name: string;
    original: string;
    lab: Lab;
    spectrum?: Spectrum;
    roomId: string;
    itemType: ItemType;
    material: Material;
  }

  let rows = $state<Row[]>([]);
  let errors = $state<Array<{ line: number; reason: string }>>([]);
  let apartmentId = $state(store.currentApartmentId);
  let illuminant = $state<"D65" | "D50" | "unknown">("D65");
  let observer = $state<2 | 10 | "unknown">(10);
  let newRoom = $state("");
  let saving = $state(false);

  const rooms = $derived(roomsOf(apartmentId));
  const chosen = $derived(rows.filter((r) => r.take));
  const knownCount = $derived(rows.filter((r) => r.known).length);

  const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

  function guessRoom(name: string): string {
    // «гостиная» в названии замера → комната «Гостиная» (без учёта окончания).
    const text = name.toLowerCase();
    return rooms.find((r) => r.name.length > 3 && text.includes(r.name.toLowerCase().slice(0, -2)))?.id ?? "";
  }

  async function onFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const bytes = await file.arrayBuffer();
      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder("windows-1251").decode(bytes);
      }
      const report = parseDeviceCsv(text);
      errors = report.errors;
      rows = report.rows.map((row) => {
        const known = store.cards.some((card) => sameLab(card.lab, row.lab));
        return {
          line: row.line,
          take: !known,
          known,
          name: capital(row.name),
          original: row.name,
          lab: row.lab,
          spectrum: row.spectrum,
          roomId: guessRoom(row.name),
          ...guessKind(row.name),
        };
      });
      if (!rows.length) toast("В файле нет замеров", "warn");
    } catch (error) {
      toast((error as Error).message, "warn");
    }
  }

  function setAll<K extends "roomId" | "itemType" | "material">(key: K, event: Event): void {
    const select = event.currentTarget as HTMLSelectElement;
    if (select.value === "-") return;
    for (const row of rows) if (row.take) row[key] = select.value as Row[K];
    select.value = "-";
  }

  async function createRoom(): Promise<void> {
    if (!newRoom.trim()) return;
    await addRoom(apartmentId, newRoom.trim());
    toast("Комната добавлена — выберите её у замеров");
    newRoom = "";
  }

  async function save(): Promise<void> {
    if (!chosen.length || saving) return;
    saving = true;
    try {
      const start = Date.now();
      const cards: StoredCard[] = chosen.map((row, index) => {
        // Порядок файла сохраняется: первая строка окажется первой в списке.
        const at = new Date(start - index).toISOString();
        const lab = { ...row.lab };
        return {
          id: uid(),
          apartmentId,
          roomId: row.roomId || undefined,
          title: row.name.trim() || "Без названия",
          measuredWhat: row.original,
          itemType: row.itemType,
          material: row.material,
          finish: "matte",
          lab,
          hex: labToHex(lab),
          lrv: lrvFromLab(lab),
          illuminant,
          observer,
          device: "ColorMeter Pro",
          source: "device-import",
          spectrum: row.spectrum ? $state.snapshot(row.spectrum) : undefined,
          createdAt: at,
          updatedAt: at,
        };
      });
      await putAll({ cards: JSON.parse(JSON.stringify(cards)) });
      await markChanged(cards.length);
      await reload();
      store.currentApartmentId = apartmentId;
      toast(`Загружено: ${plural(cards.length, "цвет", "цвета", "цветов")}`);
      go("colors");
    } catch (error) {
      toast(`Не загрузилось: ${(error as Error).message}`, "warn");
      saving = false;
    }
  }
</script>

<div class="screen" class:with-action={rows.length > 0}>
  <div class="topbar">
    <button class="btn icon-btn" aria-label="Назад" onclick={() => history.back()}><Icon name="back" /></button>
    <h1>С прибора</h1>
  </div>

  <label class="btn block file-btn" class:primary={rows.length === 0}>
    {rows.length ? "Выбрать другой файл" : "Выбрать файл .csv"}
    <input type="file" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel" onchange={onFile} />
  </label>

  {#if rows.length === 0}
    <p class="muted">
      Выгрузите замеры в приложении колориметра и выберите файл здесь.
      Уже загруженные цвета повторно не добавятся.
    </p>
  {/if}

  {#if errors.length}
    <div class="note warn">
      {#each errors.slice(0, 10) as error (error.line)}
        Строка {error.line}: {error.reason}<br />
      {/each}
    </div>
  {/if}

  {#if rows.length}
    {#if knownCount}
      <p class="note">Уже есть в приложении: {knownCount}. Они не отмечены.</p>
    {/if}

    <div class="card">
      <h2>Для всех отмеченных</h2>
      {#if store.apartments.length > 1}
        <div class="field">
          <label for="apartment">Квартира</label>
          <select id="apartment" bind:value={apartmentId} onchange={() => rows.forEach((r) => (r.roomId = ""))}>
            {#each store.apartments as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>
      {/if}
      <div class="field">
        <label for="all-room">Комната</label>
        <select id="all-room" onchange={(e) => setAll("roomId", e)}>
          <option value="-">Выбрать для всех…</option>
          <option value="">Без комнаты</option>
          {#each rooms as room (room.id)}
            <option value={room.id}>{room.name}</option>
          {/each}
        </select>
      </div>
      <div class="inline">
        <input bind:value={newRoom} placeholder="Новая комната" aria-label="Новая комната" autocomplete="off" />
        <button class="btn" onclick={createRoom}>Добавить</button>
      </div>
      <div class="cols2">
        <div class="field">
          <label for="all-item">Предмет</label>
          <select id="all-item" onchange={(e) => setAll("itemType", e)}>
            <option value="-">Для всех…</option>
            {#each Object.entries(ITEM_LABEL) as [key, label] (key)}
              <option value={key}>{label}</option>
            {/each}
          </select>
        </div>
        <div class="field">
          <label for="all-material">Материал</label>
          <select id="all-material" onchange={(e) => setAll("material", e)}>
            <option value="-">Для всех…</option>
            {#each Object.entries(MATERIAL_LABEL) as [key, label] (key)}
              <option value={key}>{label}</option>
            {/each}
          </select>
        </div>
      </div>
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
      <p class="small">Освещения и наблюдателя в файле нет — проверьте по экрану прибора.</p>
    </div>

    {#each rows as row, index (row.line)}
      <div class="card">
        <label class="pick">
          <span class="swatch" style={`background:${labToHex(row.lab)}`}></span>
          <span class="small">L {row.lab.L} · a {row.lab.a} · b {row.lab.b}{row.known ? " · уже есть" : ""}</span>
          <input type="checkbox" bind:checked={rows[index].take} aria-label={`Загрузить: ${row.name}`} />
        </label>
        {#if row.take}
          <input bind:value={rows[index].name} aria-label="Название" />
          <select bind:value={rows[index].roomId} aria-label="Комната">
            <option value="">Без комнаты</option>
            {#each rooms as room (room.id)}
              <option value={room.id}>{room.name}</option>
            {/each}
          </select>
          <div class="cols2">
            <select bind:value={rows[index].itemType} aria-label="Предмет">
              {#each Object.entries(ITEM_LABEL) as [key, label] (key)}
                <option value={key}>{label}</option>
              {/each}
            </select>
            <select bind:value={rows[index].material} aria-label="Материал">
              {#each Object.entries(MATERIAL_LABEL) as [key, label] (key)}
                <option value={key}>{label}</option>
              {/each}
            </select>
          </div>
        {/if}
      </div>
    {/each}
  {/if}
</div>

{#if rows.length}
  <div class="actionbar">
    <button class="btn primary" disabled={!chosen.length || saving} onclick={save}>
      Загрузить {plural(chosen.length, "цвет", "цвета", "цветов")}
    </button>
  </div>
{/if}
