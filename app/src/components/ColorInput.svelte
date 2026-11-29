<script lang="ts">
  /**
   * Ввод цвета: по умолчанию Lab с прибора; HEX и коды красок свёрнуты.
   * Значения не из прибора помечаются через origin, пока числа не меняли.
   */
  import { colorKey, findByCode, labToHex, parseHex, type Lab, type PaletteSystem } from "@palette/core";
  import NumberInput from "./NumberInput.svelte";
  import { uid, put } from "../lib/db";
  import { markChanged, reload, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";
  import { SYSTEM_HINT } from "../lib/format";
  import type { Origin } from "../lib/origin";

  interface Props {
    prefix: string;
    L: string;
    a: string;
    b: string;
    origin: Origin | null;
  }

  let { prefix, L = $bindable(), a = $bindable(), b = $bindable(), origin = $bindable() }: Props = $props();

  type Mode = "HEX" | "AnnaN" | "AnnaT" | "AnnaD";
  const MODES: Array<[Mode, string]> = [["HEX", "HEX"], ["AnnaN", "NCS"], ["AnnaT", "AnnaT"], ["AnnaD", "AnnaD"]];

  let open = $state(false);
  let mode = $state<Mode>("HEX");
  let text = $state("");
  let known = $state("");

  const system = $derived(mode === "HEX" ? null : (mode as PaletteSystem));
  const found = $derived(system ? findByCode(store.palette, system, text) : []);
  const total = $derived(system ? store.palette.filter((p) => p.system === system).length : 0);
  /** Этот код уже есть в справочнике точно. */
  const exists = $derived(
    Boolean(system) && store.palette.some((p) => colorKey(p) === colorKey({ system: system!, code: text })),
  );

  function fill(lab: Lab, from: string): void {
    L = String(lab.L);
    a = String(lab.a);
    b = String(lab.b);
    origin = { text: from, key: `${L}|${a}|${b}` };
  }

  function typeHex(value: string): void {
    text = value;
    // Подставляем только полный HEX, чтобы цвет не прыгал на третьем знаке.
    const parsed = value.trim().replace(/^#/, "").length === 6 ? parseHex(value) : null;
    if (parsed) fill(parsed.lab, `по HEX ${parsed.hex}`);
  }

  function choose(next: Mode): void {
    mode = next;
    text = "";
    known = "";
  }

  /** Незнакомый код: запоминаем его с HEX, который ввёл человек. */
  async function remember(): Promise<void> {
    const parsed = parseHex(known);
    const code = text.trim();
    if (!system || !code || !parsed) return;
    await put("palette", {
      id: uid(),
      system,
      code,
      edition: system === "AnnaN" ? "NCS 2050" : undefined,
      lab: parsed.lab,
      hex: parsed.hex,
      source: "по HEX, введён вручную",
    });
    await markChanged();
    await reload();
    fill(parsed.lab, `по коду ${code} (задан через HEX ${parsed.hex})`);
    known = "";
    toast("Код запомнен в справочнике");
  }
</script>

<div class="cols3">
  <NumberInput id={`${prefix}-L`} label="L" bind:value={L} />
  <NumberInput id={`${prefix}-a`} label="a" bind:value={a} allowSign />
  <NumberInput id={`${prefix}-b`} label="b" bind:value={b} allowSign />
</div>

<details bind:open>
  <summary>HEX или код краски</summary>
  <div class="stack">
    <div class="segment" role="group" aria-label="Как ввести цвет">
      {#each MODES as [key, label] (key)}
        <button type="button" aria-pressed={mode === key} onclick={() => choose(key)}>{label}</button>
      {/each}
    </div>

    {#if mode === "HEX"}
      <div class="field">
        <label for={`${prefix}-hex`}>HEX, шесть знаков</label>
        <input
          id={`${prefix}-hex`}
          value={text}
          placeholder="#A1B2C3"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          oninput={(event) => typeHex(event.currentTarget.value)}
        />
      </div>
    {:else}
      <div class="field">
        <label for={`${prefix}-code`}>{SYSTEM_HINT[mode]}</label>
        <input
          id={`${prefix}-code`}
          bind:value={text}
          placeholder={mode === "AnnaN" ? "S 2050-Y90R" : "Код или название"}
          autocomplete="off"
          spellcheck="false"
        />
      </div>

      {#each found as row (row.id)}
        <button type="button" class="row" onclick={() => fill(row.lab, `по коду ${row.code} из справочника`)}>
          <span class="swatch" style={`background:${labToHex(row.lab)}`}></span>
          <span><strong>{row.code}</strong>{#if row.name}<br /><span class="small">{row.name}</span>{/if}</span>
          <span class="end small">Взять</span>
        </button>
      {/each}

      {#if total === 0}
        <p class="small">В вашем справочнике пока нет таких кодов. Загрузить список можно на вкладке «Данные».</p>
      {/if}
      {#if text.trim().length >= 3 && !exists}
        <div class="field">
          <label for={`${prefix}-known`}>Нет нужного? Впишите HEX этого кода с сайта или веера</label>
          <div class="inline">
            <input id={`${prefix}-known`} bind:value={known} placeholder="#A1B2C3" autocomplete="off" spellcheck="false" />
            <button type="button" class="btn" disabled={!parseHex(known)} onclick={remember}>Запомнить</button>
          </div>
        </div>
      {/if}
    {/if}

    {#if origin && origin.key === `${L}|${a}|${b}`}
      <p class="note">Цвет взят {origin.text}. Это не замер прибором.</p>
    {/if}
  </div>
</details>
