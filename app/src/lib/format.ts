/** Подписи и справочники, чтобы они не расползались по компонентам. */
import type { Finish, ItemType, Material, Role } from "@palette/core";

export const ITEM_LABEL: Record<ItemType, string> = {
  walls: "Стены",
  floor: "Пол",
  ceiling: "Потолок",
  furniture: "Мебель",
  textile: "Текстиль",
  decor: "Декор",
};

export const MATERIAL_LABEL: Record<Material, string> = {
  paint: "Краска",
  wood: "Дерево",
  fabric: "Ткань",
  ceramic: "Керамика",
  other: "Другое",
};

export const FINISH_LABEL: Record<Finish, string> = {
  matte: "Матовая",
  "semi-matte": "Полуматовая",
  glossy: "Глянцевая",
};

export const ROLE_LABEL: Record<Role, string> = {
  walls: "Стены",
  floor: "Пол",
  ceiling: "Потолок",
  textile: "Шторы",
  furniture: "Диван / стулья",
  pillow: "Подушка",
  throw: "Плед",
  rug: "Ковёр",
  picture: "Картина",
  wardrobe: "Шкаф",
  lamp: "Торшер",
  shelf: "Полка",
  vase: "Ваза",
  accent: "Другой акцент",
};

export const SYSTEM_LABEL: Record<string, string> = {
  AnnaN: "AnnaN · NCS 2050",
  AnnaT: "AnnaT",
  AnnaD: "AnnaD",
  custom: "Свой цвет",
};

export const SYSTEM_HINT: Record<string, string> = {
  AnnaN: "Коды NCS 2050",
  AnnaT: "Коды Tikkurila",
  AnnaD: "Коды Dulux",
  custom: "Личный цвет без кода палитры",
};

export function signed(value: number, digits = 1): string {
  const s = value.toFixed(digits);
  return value > 0 ? `+${s}` : s;
}

export const LEVEL_LABEL = { ok: "норма", warn: "внимание", risk: "риск" } as const;

/** Доли по умолчанию, пока площади неизвестны. */
export const ROLE_SHARE: Record<Role, number> = {
  walls: 55,
  floor: 20,
  ceiling: 20,
  textile: 7,
  furniture: 15,
  pillow: 2,
  throw: 3,
  rug: 6,
  picture: 3,
  wardrobe: 10,
  lamp: 2,
  shelf: 2,
  vase: 1,
  accent: 3,
};

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

export function plural(n: number, one: string, few: string, many: string): string {
  const tail = n % 100;
  const last = n % 10;
  const word = tail > 10 && tail < 15 ? many : last === 1 ? one : last > 1 && last < 5 ? few : many;
  return `${n} ${word}`;
}
