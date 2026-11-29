<script lang="ts">
  interface Props {
    id: string;
    label: string;
    value: string;
    allowSign?: boolean;
    hint?: string;
  }

  let { id, label, value = $bindable(), allowSign = false, hint }: Props = $props();

  function normalize(raw: string): string {
    return raw.replace(/[^\d.,\-+]/g, "").replace(",", ".");
  }

  function toggleSign(): void {
    if (value.startsWith("-")) {
      value = value.slice(1);
    } else if (value !== "" && value !== "0") {
      value = `-${value}`;
    } else {
      value = "-";
    }
  }
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="number-row">
    <input
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      spellcheck="false"
      placeholder="0"
      value={value}
      oninput={(event) => (value = normalize((event.currentTarget as HTMLInputElement).value))}
    />
    {#if allowSign}
      <button
        type="button"
        class="sign"
        aria-label="Сменить знак"
        title="Сменить знак"
        onclick={toggleSign}
      >±</button>
    {/if}
  </div>
  {#if hint}<span class="hint">{hint}</span>{/if}
</div>
