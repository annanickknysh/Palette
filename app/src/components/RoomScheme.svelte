<script lang="ts">
  /**
   * Условная комната: каждая роль — свой предмет, цвета без теней.
   * Несколько цветов одной роли делят предмет на полосы пропорционально долям.
   * Размеры частей условные и не показывают площадь.
   */
  import type { Role } from "@palette/core";
  import { ROLE_LABEL } from "../lib/format";
  import { CORNERS, SHAPES, VIEW_BOX, WINDOW, type Shape } from "../lib/scheme";

  interface Part {
    role: Role;
    color: string;
    share: number;
  }

  /** uid нужен, когда на экране две схемы: идентификаторы обрезки не должны совпасть. */
  let { parts, uid = "room", caption = true }: { parts: Part[]; uid?: string; caption?: boolean } = $props();

  /** «Другой акцент» занимает картину и вазу, пока у них нет своих цветов. */
  function own(role: Role): Part[] {
    const direct = parts.filter((p) => p.role === role);
    if (direct.length || (role !== "picture" && role !== "vase")) return direct;
    return parts.filter((p) => p.role === "accent");
  }

  function stripes(shape: Shape): Array<{ x: number; width: number; color: string }> {
    const list = own(shape.role);
    const total = list.reduce((sum, p) => sum + p.share, 0);
    let x = shape.from;
    return list.map((p) => {
      const width = (shape.to - shape.from) * (total > 0 ? p.share / total : 1 / list.length);
      const stripe = { x, width, color: p.color };
      x += width;
      return stripe;
    });
  }

  const drawn = $derived(SHAPES.map((shape) => ({ ...shape, stripes: stripes(shape) })));
  const described = $derived(
    drawn.filter((s) => s.stripes.length).map((s) => ROLE_LABEL[s.role].toLowerCase()).join(", "),
  );
  const incomplete = $derived(drawn.some((s) => !s.stripes.length));
</script>

<figure class="scheme">
  <svg viewBox={VIEW_BOX} role="img" aria-label={`Схема комнаты: ${described || "пока пустая"}`}>
    <defs>
      {#each drawn as item (item.role)}
        <clipPath id={`${uid}-${item.role}`}><path d={item.path} /></clipPath>
      {/each}
    </defs>

    {#each drawn as item (item.role)}
      {#if item.stripes.length}
        <g clip-path={`url(#${uid}-${item.role})`}>
          {#each item.stripes as stripe, i (i)}
            <rect x={stripe.x} y="0" width={stripe.width + 0.5} height="270" fill={stripe.color} />
          {/each}
        </g>
        <path class="edge" d={item.path} />
      {:else}
        <path class="empty-part" class:solid={item.role === "walls"} d={item.path} />
      {/if}
      {#if item.role === "walls"}
        <path class="window" d={WINDOW} />
        <path class="edge" d={CORNERS} />
      {/if}
    {/each}
  </svg>
  {#if caption}
    <figcaption class="small">
      Схема условная: размеры не показывают площадь.
      {#if incomplete}Пунктиром — ещё не выбрано.{/if}
    </figcaption>
  {/if}
</figure>
