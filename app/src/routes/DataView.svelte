<script lang="ts">
  import { hexToLab, hexToRgb, labToHex } from "@palette/core";
  import {
    clearAll,
    getAll,
    put,
    uid,
    type Apartment,
    type PaletteRow,
    type Room,
    type RoomItem,
    type StoredCard,
  } from "../lib/db";
  import { reload, store } from "../lib/state.svelte";

  let csv = $state("");
  let message = $state("");

  const counts = $derived({
    AnnaN: store.palette.filter((p) => p.system === "AnnaN").length,
    AnnaT: store.palette.filter((p) => p.system === "AnnaT").length,
    AnnaD: store.palette.filter((p) => p.system === "AnnaD").length,
  });

  const SYSTEM_ALIASES: Record<string, "AnnaN" | "AnnaT" | "AnnaD"> = {
    annan: "AnnaN",
    ncs: "AnnaN",
    annat: "AnnaT",
    tikkurila: "AnnaT",
    annad: "AnnaD",
    dulux: "AnnaD",
  };

  function parseCsv(text: string): PaletteRow[] {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const delimiter = lines[0]!.includes(";") ? ";" : ",";
    const rows: PaletteRow[] = [];

    for (const line of lines) {
      const parts = line.split(delimiter).map((p) => p.trim().replace(/^"|"$/g, ""));
      if (!parts.length) continue;
      const head = parts[0]!.toLowerCase();
      if (head === "system" || head === "система") continue;

      const [rawSystem, code, name, rawL, rawA, rawB, edition] = parts;
      const system = SYSTEM_ALIASES[(rawSystem ?? "").toLowerCase()];
      if (!system || !code) continue;

      const L = Number((rawL ?? "").replace(",", "."));
      const a = Number((rawA ?? "").replace(",", "."));
      const b = Number((rawB ?? "").replace(",", "."));
      if (![L, a, b].every(Number.isFinite)) continue;

      rows.push({
        id: uid(),
        system,
        code,
        name: name || undefined,
        edition: edition || (system === "AnnaN" ? "NCS 2050" : undefined),
        lab: { L, a, b },
        hex: labToHex({ L, a, b }),
        source: "csv",
      });
    }
    return rows;
  }

  async function importCsv(): Promise<void> {
    const rows = parseCsv(csv);
    if (!rows.length) {
      message = "Не нашла строк. Формат: system;code;name;L;a;b;edition";
      return;
    }
    for (const row of rows) await put("palette", row);
    await reload();
    message = `Добавлено цветов: ${rows.length}`;
    csv = "";
  }

  async function onCsvFile(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    csv = await file.text();
  }

  function download(name: string, content: string, type = "application/json"): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportBackup(): Promise<void> {
    const [apartments, rooms, cards, palette, roomItems] = await Promise.all([
      getAll<Apartment>("apartments"),
      getAll<Room>("rooms"),
      getAll<StoredCard>("cards"),
      getAll<PaletteRow>("palette"),
      getAll<RoomItem>("roomItems"),
    ]);
    const payload = {
      manifest: {
        version: 1,
        app: "palette-apartment",
        exportedAt: new Date().toISOString(),
        counts: {
          apartments: apartments.length,
          rooms: rooms.length,
          cards: cards.length,
          palette: palette.length,
        },
      },
      apartments,
      rooms,
      cards,
      palette,
      roomItems,
    };
    download(`palette-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
  }

  async function onRestore(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      for (const storeName of ["apartments", "rooms", "cards", "palette", "roomItems"] as const) {
        for (const row of data[storeName] ?? []) {
          await put(storeName, row);
        }
      }
      await reload();
      message = "Копия загружена.";
    } catch (error) {
      message = `Не получилось: ${(error as Error).message}`;
    }
  }

  async function reset(): Promise<void> {
    if (!confirm("Удалить все данные приложения?")) return;
    await clearAll();
    await reload();
    message = "Данные очищены.";
  }

  function onSample(): void {
    const samples: PaletteRow[] = [
      { code: "S 3010-Y70R", name: "Тёплый беж", L: 68.4, a: 8.9, b: 14.2 },
      { code: "S 7010-R90B", name: "Тёмный синий", L: 29.1, a: 0.7, b: -9.6 },
      { code: "S 1500-N", name: "Светло-серый", L: 88.2, a: 0.3, b: 1.1 },
    ].map((s) => ({
      id: uid(),
      system: "AnnaN" as const,
      edition: "NCS 2050",
      code: s.code,
      name: s.name,
      lab: { L: s.L, a: s.a, b: s.b },
      hex: labToHex({ L: s.L, a: s.a, b: s.b }),
      source: "sample",
    }));
    Promise.all(samples.map((s) => put("palette", s))).then(async () => {
      await reload();
      message = "Добавлены три демонстрационных цвета.";
    });
  }
</script>

<div class="screen">
  <div class="topbar">
    <h1>Данные</h1>
  </div>

  <div class="card">
    <h2 style="margin-bottom:8px">Палитры</h2>
    <table class="table">
      <tbody>
        <tr><td>AnnaN · NCS 2050</td><td>{counts.AnnaN} цветов</td></tr>
        <tr><td>AnnaT</td><td>{counts.AnnaT} цветов</td></tr>
        <tr><td>AnnaD</td><td>{counts.AnnaD} цветов</td></tr>
      </tbody>
    </table>
    <p class="muted" style="margin-top:8px">
      Справочник наполняется вручную или из CSV: <code>system;code;name;L;a;b;edition</code>
    </p>
  </div>

  <div class="field">
    <label for="csvfile">Загрузить CSV</label>
    <input id="csvfile" type="file" accept=".csv,text/csv" onchange={onCsvFile} />
  </div>

  <div class="field">
    <label for="csv">Или вставить строки</label>
    <textarea id="csv" rows="4" bind:value={csv} placeholder="AnnaN;S 3010-Y70R;Тёплый беж;68.4;8.9;14.2;NCS 2050"></textarea>
  </div>

  <div class="row" style="margin-bottom:12px">
    <button class="ghost" onclick={importCsv}>Импортировать</button>
    <button class="ghost" onclick={onSample}>Три примера</button>
  </div>

  {#if message}<p class="muted" style="margin-bottom:12px">{message}</p>{/if}

  <div class="card">
    <h2 style="margin-bottom:8px">Резервная копия</h2>
    <p class="muted" style="margin-bottom:12px">
      Один файл со всеми карточками, комнатами и справочником. Фото пока не входят.
    </p>
    <div class="row">
      <button class="ghost" onclick={exportBackup}>Сохранить копию</button>
      <label class="ghost" style="text-align:center;cursor:pointer">
        Загрузить копию
        <input type="file" accept="application/json" style="display:none" onchange={onRestore} />
      </label>
    </div>
  </div>

  <button class="danger" onclick={reset}>Удалить все данные</button>

  <p class="muted" style="margin-top:24px">
    Приложение работает офлайн. Все данные хранятся на устройстве.
  </p>
</div>
