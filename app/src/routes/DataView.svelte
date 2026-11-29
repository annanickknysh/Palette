<script lang="ts">
  import { labToHex } from "@palette/core";
  import NumberInput from "../components/NumberInput.svelte";
  import Modal from "../components/Modal.svelte";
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
  import { toast } from "../lib/toast.svelte";
  import { SYSTEM_LABEL } from "../lib/format";

  let csv = $state("");
  let csvOpen = $state(false);
  let manualOpen = $state(false);
  let resetOpen = $state(false);

  let system = $state<"AnnaN" | "AnnaT" | "AnnaD">("AnnaN");
  let code = $state("");
  let name = $state("");
  let L = $state("");
  let a = $state("");
  let b = $state("");
  let edition = $state("NCS 2050");

  const counts = $derived({
    AnnaN: store.palette.filter((p) => p.system === "AnnaN").length,
    AnnaT: store.palette.filter((p) => p.system === "AnnaT").length,
    AnnaD: store.palette.filter((p) => p.system === "AnnaD").length,
  });

  const empty = $derived(store.palette.length === 0);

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

      const [rawSystem, rawCode, rawName, rawL, rawA, rawB, rawEdition] = parts;
      const parsedSystem = SYSTEM_ALIASES[(rawSystem ?? "").toLowerCase()];
      if (!parsedSystem || !rawCode) continue;

      const lv = Number((rawL ?? "").replace(",", "."));
      const av = Number((rawA ?? "").replace(",", "."));
      const bv = Number((rawB ?? "").replace(",", "."));
      if (![lv, av, bv].every(Number.isFinite)) continue;

      rows.push({
        id: uid(),
        system: parsedSystem,
        code: rawCode,
        name: rawName || undefined,
        edition: rawEdition || (parsedSystem === "AnnaN" ? "NCS 2050" : undefined),
        lab: { L: lv, a: av, b: bv },
        hex: labToHex({ L: lv, a: av, b: bv }),
        source: "csv",
      });
    }
    return rows;
  }

  async function importCsv(): Promise<void> {
    const rows = parseCsv(csv);
    if (!rows.length) {
      toast("Не нашла строк нужного формата", "warn");
      return;
    }
    for (const row of rows) await put("palette", row);
    await reload();
    toast(`Добавлено цветов: ${rows.length}`);
    csv = "";
    csvOpen = false;
  }

  async function onCsvFile(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    csv = await file.text();
  }

  async function addManual(): Promise<void> {
    const lv = Number(L.replace(",", "."));
    const av = Number(a.replace(",", "."));
    const bv = Number(b.replace(",", "."));
    if (!code.trim() || ![lv, av, bv].every(Number.isFinite)) {
      toast("Нужны код и три числа", "warn");
      return;
    }
    await put("palette", {
      id: uid(),
      system,
      code: code.trim(),
      name: name.trim() || undefined,
      edition: edition.trim() || undefined,
      lab: { L: lv, a: av, b: bv },
      hex: labToHex({ L: lv, a: av, b: bv }),
      source: "manual",
    });
    await reload();
    toast("Цвет добавлен в справочник");
    code = "";
    name = "";
    L = "";
    a = "";
    b = "";
  }

  function downloadCsvTemplate(): void {
    const template = [
      "system;code;name;L;a;b;edition",
      "AnnaN;S 3010-Y70R;Тёплый беж;68.4;8.9;14.2;NCS 2050",
      "AnnaT;F476;;71.2;7.1;12.9;",
      "AnnaD;46BB 08/059;Sapphire Splendour;36.4;5.2;-16.1;",
    ].join("\n");
    download("palette-template.csv", template, "text/csv");
    toast("Шаблон сохранён");
  }

  function download(name: string, content: string, type = "application/json"): void {
    const blob = new Blob([content], { type: `${type};charset=utf-8` });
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
    toast("Копия сохранена");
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
      toast("Копия загружена");
    } catch (error) {
      toast(`Не получилось: ${(error as Error).message}`, "warn");
    }
  }

  async function reset(): Promise<void> {
    resetOpen = false;
    await clearAll();
    await reload();
    toast("Данные очищены", "warn");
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
      toast("Добавлены три демонстрационных цвета");
    });
  }
</script>

<div class="screen">
  <div class="topbar">
    <h1>Справочник и данные</h1>
  </div>

  {#if empty}
    <div class="card intro">
      <div class="card-title">С чего начать</div>
      <p class="muted">
        Чтобы приложение подбирало ближайшие цвета, в справочник нужно внести
        цвета палитр. Три способа:
      </p>
      <ol class="steps">
        <li><strong>Замером прибора.</strong> Внесите цвет вручную — код, название и три числа.</li>
        <li><strong>Из CSV.</strong> Скачайте шаблон, заполните в таблице и загрузите обратно.</li>
        <li><strong>Из веера.</strong> Смотрите код на веере, Lab — на приборе.</li>
      </ol>
      <div class="row">
        <button class="ghost" onclick={downloadCsvTemplate}>Шаблон CSV</button>
        <button class="ghost" onclick={() => (manualOpen = true)}>Внести вручную</button>
      </div>
      <button class="link" style="margin-top:12px" onclick={onSample}>
        Или добавить три демонстрационных цвета
      </button>
    </div>
  {:else}
    <div class="card">
      <div class="card-title">Палитры</div>
      <table class="table">
        <tbody>
          <tr><td>{SYSTEM_LABEL.AnnaN}</td><td>{counts.AnnaN} цветов</td></tr>
          <tr><td>{SYSTEM_LABEL.AnnaT}</td><td>{counts.AnnaT} цветов</td></tr>
          <tr><td>{SYSTEM_LABEL.AnnaD}</td><td>{counts.AnnaD} цветов</td></tr>
        </tbody>
      </table>
      <div class="row" style="margin-top:12px">
        <button class="ghost" onclick={() => (manualOpen = !manualOpen)}>Добавить цвет</button>
        <button class="ghost" onclick={() => (csvOpen = !csvOpen)}>Загрузить CSV</button>
      </div>
    </div>
  {/if}

  {#if manualOpen}
    <div class="card">
      <div class="card-title">Новый цвет справочника</div>
      <div class="field">
        <label for="system">Система</label>
        <select id="system" bind:value={system}>
          <option value="AnnaN">AnnaN · NCS 2050</option>
          <option value="AnnaT">AnnaT</option>
          <option value="AnnaD">AnnaD</option>
        </select>
      </div>
      <div class="row">
        <div class="field">
          <label for="code">Код</label>
          <input id="code" bind:value={code} placeholder="S 3010-Y70R" />
        </div>
        <div class="field">
          <label for="edition">Набор</label>
          <input id="edition" bind:value={edition} placeholder="NCS 2050" />
        </div>
      </div>
      <div class="field">
        <label for="cname">Название</label>
        <input id="cname" bind:value={name} placeholder="Тёплый беж" />
      </div>
      <div class="row">
        <NumberInput id="pL" label="L" bind:value={L} />
        <NumberInput id="pa" label="a" bind:value={a} allowSign />
        <NumberInput id="pb" label="b" bind:value={b} allowSign />
      </div>
      <button class="primary" onclick={addManual}>Добавить в справочник</button>
      <button class="link" style="margin-top:8px" onclick={() => (manualOpen = false)}>Свернуть</button>
    </div>
  {/if}

  {#if csvOpen || empty}
    <div class="card">
      <div class="card-title">Импорт CSV</div>
      <p class="muted">
        Колонки: <code>system;code;name;L;a;b;edition</code>. Разделитель — точка с запятой или запятая.
      </p>
      <div class="field" style="margin-top:10px">
        <input type="file" accept=".csv,text/csv" onchange={onCsvFile} />
      </div>
      <div class="field">
        <label for="csv">Или вставить строки</label>
        <textarea id="csv" rows="4" bind:value={csv} placeholder="AnnaN;S 3010-Y70R;Тёплый беж;68.4;8.9;14.2;NCS 2050"></textarea>
      </div>
      <button class="primary" onclick={importCsv}>Импортировать</button>
    </div>
  {/if}

  <div class="card">
    <div class="card-title">Резервная копия</div>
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

  <button class="danger" onclick={() => (resetOpen = true)}>Удалить все данные</button>

  <div class="version">
    Версия {__APP_VERSION__} · сборка {__APP_BUILD__}
    <br />{__APP_BUILD_DATE__} · работает офлайн, данные на устройстве
  </div>
</div>

<Modal
  open={resetOpen}
  title="Удалить все данные?"
  text="Исчезнут карточки, комнаты и справочник. Резервная копия останется только там, куда вы её сохранили."
  confirmText="Удалить всё"
  danger
  onconfirm={reset}
  oncancel={() => (resetOpen = false)}
/>
