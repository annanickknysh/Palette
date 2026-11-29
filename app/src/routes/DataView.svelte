<script lang="ts">
  import {
    buildBackup,
    colorKey,
    labToHex,
    mergeBackup,
    parseBackup,
    parsePaletteCsv,
    type BackupData,
    type CsvReport,
  } from "@palette/core";
  import NumberInput from "../components/NumberInput.svelte";
  import Modal from "../components/Modal.svelte";
  import { clearAll, put, putAll, replaceAll, uid, type PaletteRow } from "../lib/db";
  import { go, markBackedUp, markChanged, readAll, reload, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { SYSTEM_LABEL, formatDate, plural } from "../lib/format";

  const SYSTEMS = ["AnnaN", "AnnaT", "AnnaD"] as const;

  let csv = $state("");
  let csvReport = $state<CsvReport | null>(null);
  // raw: реактивную обёртку Svelte нельзя записать в IndexedDB.
  let incoming = $state.raw<BackupData | null>(null);
  let replaceOpen = $state(false);
  let resetOpen = $state(false);
  let busy = $state(false);

  let system = $state<(typeof SYSTEMS)[number]>("AnnaN");
  let code = $state("");
  let name = $state("");
  let L = $state("");
  let a = $state("");
  let b = $state("");
  let edition = $state("NCS 2050");

  const count = (s: string): number => store.palette.filter((p) => p.system === s).length;

  function download(fileName: string, content: BlobPart, type: string): void {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function downloadCsvTemplate(): void {
    const template = [
      "system;code;name;L;a;b;edition",
      "AnnaN;S 3010-Y70R;Тёплый беж;68.4;8.9;14.2;NCS 2050",
      "AnnaT;F476;;71.2;7.1;12.9;",
      "AnnaD;46BB 08/059;Sapphire Splendour;36.4;5.2;-16.1;",
    ].join("\n");
    // Метка порядка байтов нужна, чтобы Excel не испортил кириллицу.
    download("palette-template.csv", "﻿" + template, "text/csv;charset=utf-8");
  }

  async function onCsvFile(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const bytes = await file.arrayBuffer();
    try {
      csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      csv = new TextDecoder("windows-1251").decode(bytes);
    }
    csvReport = null;
  }

  async function importCsv(): Promise<void> {
    const report = parsePaletteCsv(csv, store.palette);
    csvReport = report;
    if (!report.rows.length) return;
    const rows: PaletteRow[] = report.rows.map((row) => ({
      ...row,
      id: uid(),
      hex: labToHex(row.lab),
      source: "csv",
    }));
    await putAll({ palette: rows });
    await markChanged(rows.length);
    await reload();
    csv = "";
  }

  async function addManual(): Promise<void> {
    const lab = { L: Number(L || NaN), a: Number(a || NaN), b: Number(b || NaN) };
    if (!code.trim() || ![lab.L, lab.a, lab.b].every(Number.isFinite) || lab.L < 0 || lab.L > 100 || Math.abs(lab.a) > 128 || Math.abs(lab.b) > 128) {
      toast("Нужны код и числа: L 0…100, a и b ±128", "warn");
      return;
    }
    const key = colorKey({ system, code: code.trim() });
    if (store.palette.some((p) => colorKey(p) === key)) {
      toast("Такой код уже есть в справочнике", "warn");
      return;
    }
    await put("palette", {
      id: uid(),
      system,
      code: code.trim(),
      name: name.trim() || undefined,
      edition: system === "AnnaN" ? edition.trim() || "NCS 2050" : undefined,
      lab,
      hex: labToHex(lab),
      source: "manual",
    });
    await markChanged();
    await reload();
    toast("Цвет добавлен в справочник");
    code = name = L = a = b = "";
  }

  async function exportBackup(): Promise<void> {
    busy = true;
    try {
      const exportedAt = new Date().toISOString();
      const zip = await buildBackup(await readAll(), { appVersion: __APP_VERSION__, exportedAt });
      download(`palette-backup-${exportedAt.slice(0, 10)}.zip`, zip as BlobPart, "application/zip");
      await markBackedUp(exportedAt);
      toast("Копия сохранена в «Загрузки»");
    } catch (error) {
      toast(`Не получилось: ${(error as Error).message}`, "warn");
    } finally {
      busy = false;
    }
  }

  async function onRestoreFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      incoming = await parseBackup(new Uint8Array(await file.arrayBuffer()));
    } catch (error) {
      toast((error as Error).message, "warn");
    }
  }

  async function merge(): Promise<void> {
    const data = incoming;
    incoming = null;
    if (!data) return;
    try {
      const result = mergeBackup(await readAll(), data, uid);
      await putAll(result.changes);
      await markChanged(result.added + result.updated + result.keptBoth);
      await reload();
      toast(`Добавлено ${result.added}, обновлено ${result.updated}, в двух версиях ${result.keptBoth}`);
    } catch (error) {
      toast(`Не получилось: ${(error as Error).message}`, "warn");
    }
  }

  async function replace(): Promise<void> {
    const data = incoming;
    replaceOpen = false;
    incoming = null;
    if (!data) return;
    try {
      await replaceAll(data);
      await markBackedUp(null);
      await reload();
      toast("Данные заменены копией");
    } catch (error) {
      toast(`Не получилось, данные не изменены: ${(error as Error).message}`, "warn");
    }
  }

  async function reset(): Promise<void> {
    resetOpen = false;
    await clearAll();
    await reload();
    toast("Данные очищены", "warn");
  }
</script>

<div class="screen">
  <div class="topbar">
    <h1>Данные</h1>
  </div>

  <div class="card">
    <h2>Замеры с прибора</h2>
    <p class="muted">Файл .csv из приложения колориметра.</p>
    <button class="btn block" onclick={() => go("import")}>Загрузить замеры</button>
  </div>

  <div class="card">
    <h2>Резервная копия</h2>
    <p class="muted">
      Один .zip со всеми карточками, комнатами, справочником и фото.
      Последняя копия: {store.backup.lastBackupAt ? formatDate(store.backup.lastBackupAt) : "ещё не было"}.
    </p>
    <button class="btn primary block" disabled={busy} onclick={exportBackup}>
      {busy ? "Собираю…" : "Сохранить копию"}
    </button>
    <label class="btn block file-btn">
      Загрузить копию
      <input type="file" accept=".zip,.json,application/zip,application/json" onchange={onRestoreFile} />
    </label>
  </div>

  <div class="card">
    <h2>Справочник палитр</h2>
    <dl class="values">
      {#each SYSTEMS as item (item)}
        <div><dt>{SYSTEM_LABEL[item]}</dt><dd>{plural(count(item), "цвет", "цвета", "цветов")}</dd></div>
      {/each}
    </dl>
    {#if store.palette.length === 0}
      <p class="muted">Чтобы подбирать ближайшие коды, внесите цвета: из таблицы CSV или по одному (код с веера, Lab с прибора).</p>
    {/if}
  </div>

  <details>
    <summary>Загрузить из CSV</summary>
    <div class="stack">
      <p class="muted">Колонки: <code>system;code;name;L;a;b;edition</code></p>
      <button class="btn block" onclick={downloadCsvTemplate}>Скачать шаблон</button>
      <input type="file" accept=".csv,text/csv" aria-label="CSV-файл" onchange={onCsvFile} />
      <textarea rows="4" bind:value={csv} aria-label="Строки CSV" placeholder="Или вставьте строки сюда"></textarea>
      <button class="btn primary block" disabled={!csv.trim()} onclick={importCsv}>Импортировать</button>
      {#if csvReport}
        <div class="note" class:warn={csvReport.errors.length > 0}>
          Добавлено: {csvReport.rows.length}. Пропущено повторов: {csvReport.duplicates.length}. Ошибок: {csvReport.errors.length}.
          {#each csvReport.errors.slice(0, 20) as error (error.line)}
            <br />Строка {error.line}: {error.reason}
          {/each}
          {#if csvReport.errors.length > 20}<br />…и ещё {csvReport.errors.length - 20}{/if}
        </div>
      {/if}
    </div>
  </details>

  <details>
    <summary>Добавить один цвет</summary>
    <div class="stack">
      <div class="field">
        <label for="system">Система</label>
        <select id="system" bind:value={system}>
          {#each SYSTEMS as item (item)}
            <option value={item}>{SYSTEM_LABEL[item]}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label for="code">Код</label>
        <input id="code" bind:value={code} autocomplete="off" />
      </div>
      <div class="field">
        <label for="cname">Название</label>
        <input id="cname" bind:value={name} autocomplete="off" />
      </div>
      {#if system === "AnnaN"}
        <div class="field">
          <label for="edition">Набор</label>
          <input id="edition" bind:value={edition} />
        </div>
      {/if}
      <div class="cols3">
        <NumberInput id="pL" label="L" bind:value={L} />
        <NumberInput id="pa" label="a" bind:value={a} allowSign />
        <NumberInput id="pb" label="b" bind:value={b} allowSign />
      </div>
      <button class="btn primary block" onclick={addManual}>Добавить в справочник</button>
    </div>
  </details>

  <button class="btn danger block" onclick={() => (resetOpen = true)}>Удалить все данные</button>

  <div class="version">
    Версия {__APP_VERSION__} · сборка {__APP_BUILD__}
    <br />{__APP_BUILD_DATE__} · работает офлайн, данные на устройстве
  </div>
</div>

{#if incoming && !replaceOpen}
  <div class="overlay">
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Загрузить копию">
      <h2>Что сделать с копией?</h2>
      <p class="muted">
        В ней: {plural(incoming.cards.length, "карточка", "карточки", "карточек")},
        {plural(incoming.rooms.length, "комната", "комнаты", "комнат")},
        {plural(incoming.palette.length, "цвет", "цвета", "цветов")} справочника.
      </p>
      <button class="btn primary block" onclick={merge}>Объединить с тем, что есть</button>
      <button class="btn block" onclick={() => (replaceOpen = true)}>Заменить всё</button>
      <button class="btn quiet block" onclick={() => (incoming = null)}>Отмена</button>
    </div>
  </div>
{/if}

<Modal
  open={replaceOpen}
  title="Заменить все данные?"
  text="Всё, что сейчас в приложении, будет заменено содержимым копии."
  confirmText="Заменить"
  danger
  onconfirm={replace}
  oncancel={() => (replaceOpen = false)}
/>

<Modal
  open={resetOpen}
  title="Удалить все данные?"
  text="Исчезнут карточки, комнаты и справочник. Резервная копия останется только там, куда вы её сохранили."
  confirmText="Удалить всё"
  danger
  onconfirm={reset}
  oncancel={() => (resetOpen = false)}
/>
