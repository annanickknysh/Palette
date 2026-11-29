<script lang="ts">
  interface Props {
    id: string;
    label: string;
    value: string;
    allowSign?: boolean;
  }

  let { id, label, value = $bindable(), allowSign = false }: Props = $props();

  function normalize(raw: string): string {
    return raw.replace(/−/g, "-").replace(/[^\d.,\-+]/g, "").replace(",", ".");
  }

  function toggleSign(): void {
    value = value.startsWith("-") ? value.slice(1) : `-${value}`;
  }
</script>

<div class="field number">
  <label for={id}>{label}</label>
  <input
    {id}
    type="text"
    inputmode="decimal"
    autocomplete="off"
    spellcheck="false"
    placeholder="0"
    value={value}
    oninput={(event) => (value = normalize(event.currentTarget.value))}
  />
  {#if allowSign}
    <button type="button" class="btn" aria-label={`Сменить знак ${label}`} onclick={toggleSign}>±</button>
  {/if}
</div>
