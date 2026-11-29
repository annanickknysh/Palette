<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import CardForm from "../components/CardForm.svelte";
  import { cardById, go } from "../lib/state.svelte";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
</script>

<div class="screen">
  <div class="topbar">
    <button class="btn icon-btn" aria-label="Назад" onclick={() => go(card ? `card/${card.id}` : "colors")}><Icon name="back" /></button>
    <h1>Изменить</h1>
  </div>
  {#if card}
    <CardForm {card} />
  {:else}
    <p class="empty">Карточка не найдена.</p>
  {/if}
</div>
