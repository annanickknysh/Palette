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
    ["colors", "card", "new", "pipette"].includes(route.name)
      ? "colors"
      : ["rooms", "room"].includes(route.name)
        ? "rooms"
        : "data",
  );
</script>

{#if !store.ready}
  <div class="empty">Загружаю…</div>
{:else if route.name === "card" && route.id && route.sub === "edit"}
  <CardEdit id={route.id} />
{:else if route.name === "card" && route.id}
  <CardView id={route.id} />
{:else if route.name === "new"}
  <NewMeasurement />
{:else if route.name === "pipette"}
  <Pipette cardId={route.id} />
{:else if route.name === "rooms"}
  <RoomsList />
{:else if route.name === "room" && route.id}
  <RoomView id={route.id} />
{:else if route.name === "data"}
  <DataView />
{:else}
  <Colors />
{/if}

<div class="toasts" aria-live="polite">
  {#each toasts as item (item.id)}
    <div class="toast" class:toast-warn={item.kind === "warn"}>{item.text}</div>
  {/each}
</div>

<nav class="tabs">
  <a href="#/colors" aria-current={tab === "colors" ? "page" : undefined}>
    <span class="tab-icon" aria-hidden="true">◐</span>
    Цвета
  </a>
  <a href="#/rooms" aria-current={tab === "rooms" ? "page" : undefined}>
    <span class="tab-icon" aria-hidden="true">⌂</span>
    Комнаты
  </a>
  <a href="#/data" aria-current={tab === "data" ? "page" : undefined}>
    <span class="tab-icon" aria-hidden="true">☰</span>
    Данные
  </a>
</nav>
