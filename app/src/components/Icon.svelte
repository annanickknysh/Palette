<script lang="ts">
  const PATHS = {
    back: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    edit: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
    plus: "M12 5v14M5 12h14",
    close: "M6 6l12 12M18 6L6 18",
    camera: "M4 8h3l2-2.5h6L17 8h3v11H4zM12 16.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01",
    drop: "M14 6l4 4M12.5 7.5L5 15l-1 5 5-1 7.5-7.5M13 5l3-2 5 5-2 3z",
  };

  let { name, size = 20 }: { name: keyof typeof PATHS; size?: number } = $props();
</script>

<svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <path d={PATHS[name]} />
</svg>
