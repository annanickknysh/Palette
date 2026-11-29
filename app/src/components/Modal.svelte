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
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => event.key === "Escape" && oncancel()}
    >
      <h2>{title}</h2>
      {#if text}<p class="muted">{text}</p>{/if}
      <div class="cols2">
        <button class="btn" onclick={oncancel}>{cancelText}</button>
        <button class={danger ? "btn danger-fill" : "btn primary"} onclick={onconfirm}>
          {confirmText}
        </button>
      </div>
    </div>
  </div>
{/if}
