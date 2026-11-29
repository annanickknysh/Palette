<script lang="ts">
  import { labToLinearRgb } from "@palette/core";
  import { cardById, go, reload, saveCard } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";

  let { cardId }: { cardId?: string } = $props();

  const card = $derived(cardId ? cardById(cardId) : undefined);

  let original = $state<string | null>(null);
  let corrected = $state<string | null>(null);
  let point = $state<{ x: number; y: number } | null>(null);
  let sampledHex = $state<string | null>(null);
  let warning = $state<string | null>(null);
  let busy = $state(false);

  let sourceCanvas: HTMLCanvasElement | undefined = $state();
  let resultCanvas: HTMLCanvasElement | undefined = $state();

  function srgbToLinear(v: number): number {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }

  function linearToSrgb(v: number): number {
    const c = Math.max(0, Math.min(1, v));
    const out = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.round(out * 255);
  }

  function drawSource(dataUrl: string): void {
    if (!sourceCanvas) return;
    const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / img.width);
      sourceCanvas!.width = Math.round(img.width * scale);
      sourceCanvas!.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, sourceCanvas!.width, sourceCanvas!.height);
    };
    img.src = dataUrl;
  }

  $effect(() => {
    if (card?.photo && card.photo !== original) {
      original = card.photo;
      corrected = null;
      point = null;
      sampledHex = null;
      warning = null;
      requestAnimationFrame(() => drawSource(card.photo!));
    }
  });

  function tap(event: MouseEvent): void {
    if (!sourceCanvas || !card) return;
    const rect = sourceCanvas.getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * sourceCanvas.width);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * sourceCanvas.height);
    const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const size = 8;
    const data = ctx.getImageData(
      Math.max(0, x - size),
      Math.max(0, y - size),
      size * 2 + 1,
      size * 2 + 1,
    ).data;

    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n += 1;
    }
    r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);

    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    warning =
      luminance > 0.93
        ? "Похоже на пересвет — выберите место без блика."
        : luminance < 0.05
          ? "Слишком тёмная точка — тени исправляются плохо."
          : null;

    point = { x: x / sourceCanvas.width, y: y / sourceCanvas.height };
    sampledHex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    corrected = null;
  }

  function correct(): void {
    if (!sourceCanvas || !card) return;
    const ctx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const target = labToLinearRgb(card.lab);

    const image = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
    const data = image.data;

    // Средний цвет выбранной области в линейном свете
    const cx = Math.round((point?.x ?? 0.5) * sourceCanvas.width);
    const cy = Math.round((point?.y ?? 0.5) * sourceCanvas.height);
    const size = 8;
    const sx = Math.max(0, cx - size);
    const sy = Math.max(0, cy - size);
    const sw = Math.min(size * 2 + 1, sourceCanvas.width - sx);
    const sh = Math.min(size * 2 + 1, sourceCanvas.height - sy);
    const region = ctx.getImageData(sx, sy, sw, sh).data;

    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < region.length; i += 4) {
      r += srgbToLinear(region[i]!);
      g += srgbToLinear(region[i + 1]!);
      b += srgbToLinear(region[i + 2]!);
      n += 1;
    }
    r /= n; g /= n; b /= n;

    const clamp = (value: number): number => Math.max(0.55, Math.min(1.8, value));
    const gain = {
      r: clamp(target.r / Math.max(r, 0.002)),
      g: clamp(target.g / Math.max(g, 0.002)),
      b: clamp(target.b / Math.max(b, 0.002)),
    };

    for (let i = 0; i < data.length; i += 4) {
      data[i] = linearToSrgb(srgbToLinear(data[i]!) * gain.r);
      data[i + 1] = linearToSrgb(srgbToLinear(data[i + 1]!) * gain.g);
      data[i + 2] = linearToSrgb(srgbToLinear(data[i + 2]!) * gain.b);
    }

    if (!resultCanvas) return;
    resultCanvas.width = sourceCanvas.width;
    resultCanvas.height = sourceCanvas.height;
    const out = resultCanvas.getContext("2d");
    if (!out) return;
    out.putImageData(image, 0, 0);
    corrected = resultCanvas.toDataURL("image/jpeg", 0.88);
    busy = false;
  }

  async function save(): Promise<void> {
    if (!card || !corrected) return;
    await saveCard({
      ...card,
      photoOriginal: card.photoOriginal ?? card.photo,
      photo: corrected,
      updatedAt: new Date().toISOString(),
    });
    await reload();
    toast("Фото выровнено и сохранено");
    go(`card/${card.id}`);
  }
</script>

<div class="screen">
  <div class="topbar">
    <button class="back" aria-label="Назад" onclick={() => (card ? go(`card/${card.id}`) : go("colors"))}>←</button>
    <h1>Выровнять фото</h1>
  </div>

  {#if !card}
    <p class="empty">Откройте пипетку из карточки цвета.</p>
  {:else if !card.photo}
    <div class="notice">
      У карточки нет фото. Добавьте снимок в карточке — и вернитесь сюда.
    </div>
    <button class="ghost" style="width:100%" onclick={() => go(`card/${card.id}/edit`)}>
      Перейти к карточке
    </button>
  {:else}
    <div class="card">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="dot" style={`background:${card.hex};width:32px;height:32px`}></span>
        <div>
          <div style="font-weight:600">{card.title}</div>
          <div class="muted">Цель: {card.hex} · L {card.lab.L.toFixed(1)} · a {card.lab.a.toFixed(1)} · b {card.lab.b.toFixed(1)}</div>
        </div>
      </div>
    </div>

    <p class="muted" style="margin-bottom:10px">
      Тапните по месту, где на фото лежит измеренная поверхность — например,
      по самой ткани, а не по блику.
    </p>

    <div class="canvas-wrap">
      <canvas bind:this={sourceCanvas} style="width:100%;border-radius:16px;display:block" onclick={tap}></canvas>
      {#if point}
        <span
          class="sample-mark"
          style={`left:${point.x * 100}%;top:${point.y * 100}%`}
        ></span>
      {/if}
    </div>

    {#if sampledHex}
      <div class="match-row" style="margin-top:10px">
        <span class="dot" style={`background:${sampledHex};width:28px;height:28px`}></span>
        <span>Точка: {sampledHex}</span>
      </div>
    {/if}

    {#if warning}<p class="callout warn">{warning}</p>{/if}

    <button class="primary" style="margin-top:14px" disabled={!point || busy} onclick={() => { busy = true; correct(); }}>
      {busy ? "Считаю…" : "Выровнять"}
    </button>

    {#if corrected}
      <div class="card" style="margin-top:16px">
        <div class="card-title">После выравнивания</div>
        <img class="photo" src={corrected} alt="Выровненное фото" />
        <p class="muted" style="margin-top:8px">
          Точно совпадает только область под точкой. Остальное — правдоподобнее,
          но не измерено.
        </p>
      </div>

      <div class="row">
        <button class="ghost" onclick={save}>Сохранить в карточку</button>
        <button class="ghost" onclick={() => { corrected = null; point = null; sampledHex = null; }}>Сбросить</button>
      </div>
    {/if}

    <canvas bind:this={resultCanvas} style="display:none"></canvas>
  {/if}
</div>
