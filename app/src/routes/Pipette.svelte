<script lang="ts">
  import { hexToLab, rankCards } from "@palette/core";
  import { cardById, go, store } from "../lib/state.svelte";

  let { cardId }: { cardId?: string } = $props();

  let image = $state<string | null>(null);
  let sampled = $state<string | null>(null);
  let sampledLab = $state<{ L: number; a: number; b: number } | null>(null);
  let candidates = $state<Array<{ id: string; title: string; hex: string; deltaE: number }>>([]);
  let canvas: HTMLCanvasElement | undefined = $state();

  const card = $derived(cardId ? cardById(cardId) : undefined);

  function onFile(event: Event): void {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      image = String(reader.result);
      requestAnimationFrame(() => drawImage());
    };
    reader.readAsDataURL(file);
  }

  function drawImage(): void {
    if (!image || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 720 / img.width);
      canvas!.width = Math.round(img.width * scale);
      canvas!.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas!.width, canvas!.height);
    };
    img.src = image;
  }

  function sample(event: MouseEvent | TouchEvent): void {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const point = "touches" in event ? event.touches[0] : event;
    if (!point) return;
    const x = Math.round(((point.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.round(((point.clientY - rect.top) / rect.height) * canvas.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 7;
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
    const rgb = { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    const hex = `#${[rgb.r, rgb.g, rgb.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    sampled = hex;
    const lab = hexToLab(hex);
    sampledLab = lab;
    candidates = rankCards(
      lab,
      store.cards.map((c) => ({ id: c.id, title: c.title, hex: c.hex, lab: c.lab })),
      3,
      15,
    );
  }
</script>

<div class="screen">
  <div class="topbar">
    <button class="back" aria-label="Назад" onclick={() => (cardId ? go(`card/${cardId}`) : go("colors"))}>←</button>
    <h1>Пипетка</h1>
  </div>

  {#if card}
    <div class="card">
      <div class="muted">Этот цвет:</div>
      <div style="display:flex;align-items:center;gap:10px;margin-top:6px">
        <div class="swatch" style={`background:${card.hex};width:36px;height:36px`}></div>
        <div>
          <div style="font-weight:600">{card.title}</div>
          <div class="muted">{card.hex}</div>
        </div>
      </div>
    </div>
  {/if}

  <div class="field">
    <label for="file">Фото</label>
    <input id="file" type="file" accept="image/*" onchange={onFile} />
  </div>

  {#if image}
    <div class="canvas-wrap">
      <canvas bind:this={canvas} style="width:100%;border-radius:16px;display:block" onclick={sample}></canvas>
    </div>
    <p class="muted">Тапните по фото — возьму средний цвет в точке.</p>
  {/if}

  {#if sampled}
    <div class="card">
      <div style="display:flex;align-items:center;gap:12px">
        <div class="swatch" style={`background:${sampled}`}></div>
        <div>
          <div style="font-weight:600">{sampled}</div>
          <div class="muted">
            {sampledLab ? `L ${sampledLab.L.toFixed(1)} · a ${sampledLab.a.toFixed(1)} · b ${sampledLab.b.toFixed(1)}` : ""}
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if candidates.length}
    <div class="card">
      <h2 style="margin-bottom:8px">Похоже на ваши карточки</h2>
      {#each candidates as candidate (candidate.id)}
        <button
          class="ghost"
          style="display:flex;align-items:center;gap:10px;width:100%;margin-bottom:8px;text-align:left"
          onclick={() => go(`card/${candidate.id}`)}
        >
          <span class="swatch" style={`background:${candidate.hex};width:28px;height:28px`}></span>
          <span style="flex:1">{candidate.title}</span>
          <span class="muted">ΔE {candidate.deltaE.toFixed(1)}</span>
        </button>
      {/each}
      <p class="muted">
        Цвет на фото зависит от света и камеры. Приложение предлагает, решение — за вами.
      </p>
    </div>
  {:else if sampled}
    <p class="muted">Похожих карточек не нашлось.</p>
  {/if}
</div>
