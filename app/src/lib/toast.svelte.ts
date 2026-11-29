/** Короткие всплывающие сообщения. */
export interface Toast {
  id: number;
  text: string;
  kind: "ok" | "warn";
}

export const toasts = $state<Toast[]>([]);
let counter = 0;

export function toast(text: string, kind: "ok" | "warn" = "ok"): void {
  const id = ++counter;
  toasts.push({ id, text, kind });
  setTimeout(() => {
    const index = toasts.findIndex((t) => t.id === id);
    if (index >= 0) toasts.splice(index, 1);
  }, 2600);
}
