<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import {
    applyGains,
    getPhotos,
    solveCorrection,
    withPhotos,
    type Correction,
  } from "@palette/core";
  import Modal from "../components/Modal.svelte";
  import { cardById, go, saveCard } from "../lib/state.svelte";
  import { loadImage } from "../lib/image";
  import { toast } from "../lib/toast.svelte";

  let { cardId, photoIndex }: { cardId?: string; photoIndex?: string } = $props();

  const card = $derived(cardId ? cardById(cardId) : undefined);
  // Всегда правим исходный снимок, чтобы поправки не накапливались.
  const index = $derived(Number(photoIndex ?? 0));
  const photos = $derived(card ? getPhotos(card) : []);
  const current = $derived(photos[index]);
  const source = $derived(current?.original ?? current?.src);

  let view = $state<HTMLCanvasElement>();
  let loupe = $state<HTMLCanvasElement>();
  /** Исходные пиксели. */
  let original: ImageData | null = null;
  let originalCanvas: HTMLCanvasElement | null = null;

  let size = $state({ w: 1, h: 1 });
  let point = $state<{ x: number; y: number } | null>(null);
  /** Диаметр кружка в процентах ширины фото. */
  let diameter = $state(8);
  let dragging = $state(false);
  let report = $state.raw<Correction | null>(null);
  let result = $state<string | null>(null);
  let showResult = $state(false);
  let busy = $state(false);
  let resetOpen = $state(false);

  $effect(() => {
    const url = source;
    const canvas = view;
    if (!url || !canvas) return;
    loadImage(url)
      .then((img) => {
        const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * scale);
        const h = Math.round(img.naturalHeight * scale);
        originalCanvas = document.createElement("canvas");
        originalCanvas.width = w;
        originalCanvas.height = h;
        const ctx = originalCanvas.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, w, h);
        original = ctx.getImageData(0, 0, w, h);
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(originalCanvas, 0, 0);
        size = { w, h };
      })
      .catch((error: Error) => toast(error.message, "warn"));
  });

  const radius = (): number => (size.w * diameter) / 200;

  /** Показывает на холсте оригинал или результат. */
  function paint(after: boolean): void {
    if (!view || !original || !originalCanvas) return;
    const ctx = view.getContext("2d")!;
    showResult = after;
    if (!after || !report) {
      ctx.drawImage(originalCanvas, 0, 0);
      return;
    }
    const copy = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height);
    applyGains(copy.data, report.gains);
    ctx.putImageData(copy, 0, 0);
  }

  function clearResult(): void {
    if (!report) return;
    report = null;
    result = null;
    paint(false);
  }

  function drawLoupe(): void {
    if (!loupe || !originalCanvas || !point) return;
    const ctx = loupe.getContext("2d")!;
    const side = Math.max(radius() * 3, size.w / 12);
    const zoom = loupe.width / side;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, loupe.width, loupe.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(originalCanvas, point.x - side / 2, point.y - side / 2, side, side, 0, 0, loupe.width, loupe.height);
    for (const [width, color] of [[5, "#000"], [2, "#fff"]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(loupe.width / 2, loupe.height / 2, radius() * zoom, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function move(event: PointerEvent): void {
    if (!view) return;
    const rect = view.getBoundingClientRect();
    const clamp = (v: number, max: number): number => Math.max(0, Math.min(max - 1, v));
    point = {
      x: clamp(((event.clientX - rect.left) / rect.width) * size.w, size.w),
      y: clamp(((event.clientY - rect.top) / rect.height) * size.h, size.h),
    };
    drawLoupe();
  }

  function down(event: PointerEvent): void {
    clearResult();
    dragging = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    // Лупа появляется в DOM после этого кадра.
    move(event);
    requestAnimationFrame(drawLoupe);
  }

  function apply(): void {
    if (!card || !point || !original) return;
    busy = true;
    // Даём кнопке перерисоваться до тяжёлого счёта.
    setTimeout(() => {
      try {
        report = solveCorrection(original!.data, size.w, size.h, { ...point!, radius: radius() }, card.lab);
        paint(true);
        result = view!.toDataURL("image/jpeg", 0.92);
      } catch (error) {
        toast((error as Error).message, "warn");
      } finally {
        busy = false;
      }
    }, 30);
  }

  async function save(): Promise<void> {
    if (!card || !current || !result) return;
    const next = photos.map((p, i) => (i === index ? { src: result!, original: p.original ?? p.src } : p));
    await saveCard({ ...withPhotos(card, next), updatedAt: new Date().toISOString() });
    toast("Фото сохранено, оригинал тоже остался");
    go(`card/${card.id}`);
  }

  async function reset(): Promise<void> {
    resetOpen = false;
    if (!card || !current?.original) return;
    const next = photos.map((p, i) => (i === index ? { src: p.original! } : p));
    await saveCard({ ...withPhotos(card, next), updatedAt: new Date().toISOString() });
    toast("Вернула исходное фото");
    go(`card/${card.id}`);
  }

  const rgb = (c: [number, number, number]): string => `rgb(${c.join(",")})`;
</script>

<div class="screen">
  <div class="topbar">
    <button class="btn icon-btn" aria-label="Назад" onclick={() => go(card ? `card/${card.id}` : "colors")}><Icon name="back" /></button>
    <h1>Пипетка</h1>
  </div>

  {#if !card}
    <p class="empty">Откройте пипетку из карточки цвета.</p>
  {:else if !source}
    <div class="note">У карточки нет фото. Добавьте снимок — и вернитесь сюда.</div>
    <button class="btn block" onclick={() => go(`card/${card.id}/edit`)}>Перейти к карточке</button>
  {:else}
    <p class="muted">Поставьте кружок на измеренную поверхность. Ведите пальцем — лупа покажет место.</p>

    <div class="stage" style={`width:min(100%, calc(46vh * ${size.w / size.h}))`} onpointerdown={down} onpointermove={(e) => dragging && move(e)} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)}>
      <canvas class="view" bind:this={view}></canvas>
      {#if point}
        <span
          class="ring"
          style={`left:${(point.x / size.w) * 100}%;top:${(point.y / size.h) * 100}%;width:${diameter}%`}
        ></span>
        {#if dragging}
          <canvas
            class="loupe"
            width="256"
            height="256"
            bind:this={loupe}
            style={`left:${(point.x / size.w) * 100}%;top:calc(${(point.y / size.h) * 100}% ${point.y / size.h < 0.4 ? "+ 56px" : "- 184px"})`}
          ></canvas>
        {/if}
      {/if}
    </div>

    <div class="field">
      <label for="diameter">Размер кружка</label>
      <input
        id="diameter"
        type="range"
        min="2"
        max="30"
        bind:value={diameter}
        oninput={clearResult}
      />
    </div>

    <div class="card">
      <div class="row">
        <span class="swatch" style={`background:${card.hex}`}></span>
        <span>Это вот этот цвет:<br /><strong>{card.title}</strong></span>
        <span class="end">{card.hex}</span>
      </div>
      {#if report}
        <div class="row">
          <span class="swatch" style={`background:${rgb(report.before)}`}></span>
          <span>Было в кружке</span>
          <span class="end"></span>
        </div>
        <div class="row">
          <span class="swatch" style={`background:${rgb(report.after)}`}></span>
          <span>Стало в кружке</span>
          <span class="end">ΔE {report.deltaE.toFixed(1)}</span>
        </div>
      {/if}
    </div>

    {#if report}
      {#if report.deltaE >= 2}
        <p class="note risk">
          Точно подогнать не получилось{report.outOfGamut ? ": этот цвет экран не показывает" : ""}.
          Попробуйте другое место без бликов и теней.
        </p>
      {/if}
      {#if report.strong}
        <p class="note warn">Правка сильная: остальное фото может выглядеть неестественно.</p>
      {/if}
      {#if report.exposure !== "ok"}
        <p class="note warn">
          {report.exposure === "bright" ? "Место пересвечено — выберите участок без блика." : "Место почти чёрное — тени исправляются плохо."}
        </p>
      {/if}

      <div class="segment" role="group" aria-label="Сравнить">
        <button aria-pressed={!showResult} onclick={() => paint(false)}>До</button>
        <button aria-pressed={showResult} onclick={() => paint(true)}>После</button>
      </div>
      <button class="btn primary block" onclick={save}>Сохранить фото</button>
    {:else}
      <button class="btn primary block" disabled={!point || busy} onclick={apply}>
        {busy ? "Считаю…" : "Сделать этим цветом"}
      </button>
    {/if}

    {#if current?.original}
      <button class="btn danger block" onclick={() => (resetOpen = true)}>Вернуть исходное фото</button>
    {/if}

    <p class="small">Точный цвет — только в кружке. Тени и смешанный свет не исправляются. Замер карточки не меняется.</p>
  {/if}
</div>

<Modal
  open={resetOpen}
  title="Вернуть исходное фото?"
  text="Поправленная версия будет удалена."
  confirmText="Вернуть"
  danger
  onconfirm={reset}
  oncancel={() => (resetOpen = false)}
/>
