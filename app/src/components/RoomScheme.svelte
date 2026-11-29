<script lang="ts">
  /**
   * Условная комната: каждая роль — своя часть рисунка, цвета без теней.
   * Несколько цветов одной роли делят её на полосы пропорционально долям.
   * Размеры частей условные и не показывают площадь.
   */
  import type { Role } from "@palette/core";
  import { ROLE_LABEL } from "../lib/format";

  interface Part {
    role: Role;
    color: string;
    share: number;
  }

  let { parts }: { parts: Part[] } = $props();

  /** Контуры ролей и горизонтальные границы, по которым они делятся. */
  const SHAPES: Record<Role, { from: number; to: number; path: string }> = {
    ceiling: { from: 0, to: 360, path: "M0 0H360L300 44H60Z" },
    walls: { from: 0, to: 360, path: "M0 0L60 44H300L360 0V270L300 196H60L0 270Z" },
    floor: { from: 0, to: 360, path: "M60 196H300L360 270H0Z" },
    // диван: спинка, подлокотники, сиденье, ножки
    furniture: {
      from: 70,
      to: 242,
      path: "M92 156v-14q0-10 10-10h108q10 0 10 10v14ZM70 164q0-8 8-8h14q8 0 8 8v50H70ZM212 164q0-8 8-8h14q8 0 8 8v50h-30ZM100 156h112v58H100ZM100 182h112M78 214h7v10h-7ZM227 214h7v10h-7Z",
    },
    // штора у окна
    textile: { from: 250, to: 296, path: "M250 62H296V70q-6 70 0 148h-46q10-76 0-148Z" },
    // картина и ваза
    accent: { from: 92, to: 354, path: "M108 74h62v40h-62ZM322 196q-12 14-4 34h20q8-20-4-34v-16h4v-5h-20v5h4Z" },
  };

  /** Порядок рисования: сначала фон, потом предметы. */
  const ORDER: Role[] = ["walls", "ceiling", "floor", "textile", "furniture", "accent"];

  function stripes(role: Role): Array<{ x: number; width: number; color: string }> {
    const own = parts.filter((p) => p.role === role);
    const total = own.reduce((sum, p) => sum + p.share, 0);
    const { from, to } = SHAPES[role];
    let x = from;
    return own.map((p) => {
      const width = ((to - from) * (total > 0 ? p.share / total : 1 / own.length));
      const stripe = { x, width, color: p.color };
      x += width;
      return stripe;
    });
  }

  const drawn = $derived(ORDER.map((role) => ({ role, ...SHAPES[role], stripes: stripes(role) })));
  const missing = $derived(ORDER.filter((role) => !parts.some((p) => p.role === role)));
  const described = $derived(
    ORDER.filter((role) => !missing.includes(role)).map((role) => ROLE_LABEL[role].toLowerCase()).join(", "),
  );
</script>

<figure class="scheme">
  <svg viewBox="0 0 360 270" role="img" aria-label={`Схема комнаты: ${described}`}>
    <defs>
      {#each drawn as item (item.role)}
        <clipPath id={`room-${item.role}`}><path d={item.path} /></clipPath>
      {/each}
    </defs>

    <!-- окно -->
    <path class="window" d="M190 66H262V126H190ZM226 66V126" />

    {#each drawn as item (item.role)}
      {#if item.stripes.length}
        <g clip-path={`url(#room-${item.role})`}>
          {#each item.stripes as stripe, i (i)}
            <rect x={stripe.x} y="0" width={stripe.width + 0.5} height="270" fill={stripe.color} />
          {/each}
        </g>
        <path class="edge" d={item.path} />
      {:else}
        <path class="empty-part" class:solid={item.role === "walls"} d={item.path} />
      {/if}
      {#if item.role === "walls"}
        <path class="window" d="M190 66H262V126H190ZM226 66V126" />
        <path class="edge" d="M60 44V196M300 44V196" />
      {/if}
    {/each}
  </svg>
  <figcaption class="small">
    Схема условная: размеры частей не показывают площадь.
    {#if missing.length}
      Пунктиром — ещё не выбрано: {missing.map((role) => ROLE_LABEL[role].toLowerCase()).join(", ")}.
    {/if}
  </figcaption>
</figure>
