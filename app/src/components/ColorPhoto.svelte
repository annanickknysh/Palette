<script lang="ts">
  /** Цвет и фото в одном окне: нажатие на миниатюру меняет их местами. */
  interface Props {
    color: string;
    photo?: string;
    label: string;
    onopen?: () => void;
  }

  let { color, photo, label, onopen }: Props = $props();

  let swapped = $state(false);
  const showPhoto = $derived(swapped && Boolean(photo));
</script>

<div class="swap">
  {#if onopen}
    <button class="swap-main" aria-label={`Открыть: ${label}`} style={`background:${color}`} onclick={onopen}>
      {#if showPhoto}<img src={photo} alt="" decoding="async" />{/if}
    </button>
  {:else}
    <div class="swap-main" style={`background:${color}`}>
      {#if showPhoto}<img src={photo} alt={`Фото: ${label}`} />{/if}
    </div>
  {/if}
  {#if photo}
    <button
      class="swap-thumb"
      aria-label={swapped ? "Показать крупно цвет" : "Показать крупно фото"}
      aria-pressed={swapped}
      style={`background:${color}`}
      onclick={() => (swapped = !swapped)}
    >
      {#if !swapped}<img src={photo} alt="" decoding="async" />{/if}
    </button>
  {/if}
</div>
