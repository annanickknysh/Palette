<script lang="ts">
  import { findNearest } from "@palette/core";
  import CardForm from "../components/CardForm.svelte";
  import Modal from "../components/Modal.svelte";
  import { cardById, deleteCard, go, store } from "../lib/state.svelte";
  import { toast } from "../lib/toast.svelte";

  let { id }: { id: string } = $props();

  const card = $derived(cardById(id));
  let confirmOpen = $state(false);

  async function remove(): Promise<void> {
    confirmOpen = false;
    if (!card) return;
    await deleteCard(card.id);
    toast("Карточка удалена", "warn");
    go("colors");
  }
</script>

{#if !card}
  <div class="screen"><p class="empty">Карточка не найдена.</p></div>
{:else}
  <div class="screen">
    <div class="topbar">
      <button class="back" aria-label="Назад" onclick={() => go(`card/${card.id}`)}>←</button>
      <h1>Изменить карточку</h1>
    </div>

    <CardForm {card} />

    <button class="danger" style="margin-top:20px" onclick={() => (confirmOpen = true)}>
      Удалить карточку
    </button>
  </div>

  <Modal
    open={confirmOpen}
    title="Удалить карточку?"
    text="Карточка исчезнет из списка и из комнат. Отменить это будет нельзя."
    confirmText="Удалить"
    danger
    onconfirm={remove}
    oncancel={() => (confirmOpen = false)}
  />
{/if}
