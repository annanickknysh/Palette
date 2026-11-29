/** Геометрия условной комнаты, viewBox 360×270. Порядок — порядок рисования. */
import type { Role } from "@palette/core";

export type SchemeRole = Exclude<Role, "accent">;

export interface Shape {
  role: SchemeRole;
  /** Горизонтальные границы: по ним цвета одной роли делят предмет на полосы. */
  from: number;
  to: number;
  path: string;
}

export const VIEW_BOX = "0 0 360 270";

/** Окно рисуется поверх стен и не красится. */
export const WINDOW = "M214 62h56v66h-56ZM242 62v66";
export const CORNERS = "M60 44V196M300 44V196";

export const SHAPES: Shape[] = [
  { role: "walls", from: 0, to: 360, path: "M0 0L60 44H300L360 0V270L300 196H60L0 270Z" },
  { role: "ceiling", from: 0, to: 360, path: "M0 0H360L300 44H60Z" },
  { role: "floor", from: 0, to: 360, path: "M60 196H300L360 270H0Z" },
  { role: "rug", from: 82, to: 276, path: "M112 214h134l30 42H82Z" },
  { role: "textile", from: 258, to: 300, path: "M262 54h36v6q-6 74 0 150h-40q10-76 4-150Z" },
  { role: "wardrobe", from: 14, to: 76, path: "M14 60h62v166H14ZM45 60v166M39 140v14M51 140v14M18 226h6v8h-6ZM66 226h6v8h-6Z" },
  { role: "picture", from: 98, to: 148, path: "M98 62h50v42H98Z" },
  { role: "shelf", from: 156, to: 206, path: "M156 98h50v6h-50ZM162 104h4v8h-4ZM196 104h4v8h-4Z" },
  { role: "vase", from: 172, to: 190, path: "M177 72h8v4h-2v5q9 9 4 17h-12q-5-8 4-17v-5h-2Z" },
  { role: "lamp", from: 308, to: 348, path: "M316 112h24l8 30h-40ZM326 142h4v86h-4ZM314 228h28v6h-28Z" },
  {
    role: "furniture",
    from: 92,
    to: 252,
    path: "M114 158v-14q0-10 10-10h96q10 0 10 10v14ZM92 166q0-8 8-8h14q8 0 8 8v50H92ZM222 166q0-8 8-8h14q8 0 8 8v50h-30ZM122 158h100v58H122ZM122 184h100M100 216h7v10h-7ZM237 216h7v10h-7Z",
  },
  { role: "pillow", from: 122, to: 160, path: "M124 156q17-6 34 0q-6 14 0 28q-17 6-34 0q6-14 0-28Z" },
  { role: "throw", from: 188, to: 238, path: "M192 156h40q6 0 6 6v46l-6-4-5 6-6-5-6 5-6-5-5 4v-30q-8-2-12-8Z" },
];
