<script lang="ts">
  import CardForm from "../components/CardForm.svelte";
  import { cardById, go } from "../lib/state.svelte";

  let { fromId }: { fromId?: string } = $props();

  const from = $derived(fromId ? cardById(fromId) : undefined);
</script>

<div class="screen">
  <div class="topbar">
    <button class="btn icon-btn" aria-label="Назад" onclick={() => go(from ? `card/${from.id}` : "colors")}>←</button>
    <h1>{from ? "Ещё замер" : "Новый замер"}</h1>
  </div>
  <CardForm {from} />
</div>
