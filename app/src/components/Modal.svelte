<script lang="ts">
  interface Props {
    open: boolean;
    title: string;
    text?: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  }

  let {
    open,
    title,
    text,
    confirmText = "Подтвердить",
    cancelText = "Отмена",
    danger = false,
    onconfirm,
    oncancel,
  }: Props = $props();
</script>

{#if open}
  <div class="overlay" role="presentation" onclick={oncancel}>
    <div
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onclick={(event) => event.stopPropagation()}
    >
      <h2>{title}</h2>
      {#if text}<p class="muted" style="margin-top:8px">{text}</p>{/if}
      <div class="sheet-actions">
        <button class="ghost" onclick={oncancel}>{cancelText}</button>
        <button class={danger ? "primary danger-bg" : "primary"} onclick={onconfirm}>
          {confirmText}
        </button>
      </div>
    </div>
  </div>
{/if}
