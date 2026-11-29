<script lang="ts">
  import { onMount } from "svelte";
  import { parseRoute, reload, store } from "./lib/state.svelte";
  import { toasts } from "./lib/toast.svelte";
  import Colors from "./routes/Colors.svelte";
  import CardView from "./routes/CardView.svelte";
  import CardEdit from "./routes/CardEdit.svelte";
  import NewMeasurement from "./routes/NewMeasurement.svelte";
  import Pipette from "./routes/Pipette.svelte";
  import RoomView from "./routes/RoomView.svelte";
  import RoomsList from "./routes/RoomsList.svelte";
  import DeviceImport from "./routes/DeviceImport.svelte";
  import TryOn from "./routes/TryOn.svelte";
  import DataView from "./routes/DataView.svelte";

  let route = $state(parseRoute());

  onMount(() => {
    reload();
    const onHash = () => {
      route = parseRoute();
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  const tab = $derived(
    ["rooms", "room"].includes(route.name) ? "rooms" : route.name === "data" ? "data" : "colors",
  );
</script>

{#if !store.ready}
  <div class="empty">Загружаю…</div>
{:else}
  {#key route}
    {#if route.name === "card" && route.id && route.sub === "edit"}
      <CardEdit id={route.id} />
    {:else if route.name === "card" && route.id}
      <CardView id={route.id} />
    {:else if route.name === "new"}
      <NewMeasurement fromId={route.id} />
    {:else if route.name === "pipette"}
      <Pipette cardId={route.id} photoIndex={route.sub} />
    {:else if route.name === "rooms"}
      <RoomsList />
    {:else if route.name === "room" && route.id}
      <RoomView id={route.id} addCardId={route.sub} />
    {:else if route.name === "try"}
      <TryOn cardId={route.id} fromRoom={route.sub} />
    {:else if route.name === "import"}
      <DeviceImport />
    {:else if route.name === "data"}
      <DataView />
    {:else}
      <Colors />
    {/if}
  {/key}
{/if}

<div class="toasts" aria-live="polite">
  {#each toasts as item (item.id)}
    <div class="toast" class:toast-warn={item.kind === "warn"}>{item.text}</div>
  {/each}
</div>

<nav class="tabs">
  <a href="#/colors" aria-current={tab === "colors" ? "page" : undefined}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
    Цвета
  </a>
  <a href="#/rooms" aria-current={tab === "rooms" ? "page" : undefined}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6" /></svg>
    Комнаты
  </a>
  <a href="#/data" aria-current={tab === "data" ? "page" : undefined}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v4H4zM5 9v11h14V9M10 13h4" /></svg>
    Данные
  </a>
</nav>
