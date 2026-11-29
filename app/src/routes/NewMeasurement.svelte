<script lang="ts">
  import CardForm from "../components/CardForm.svelte";
</script>

<div class="screen">
  <div class="topbar">
    <button class="back" aria-label="Назад" onclick={() => history.back()}>←</button>
    <h1>Новый замер</h1>
  </div>
  <CardForm />
</div>
