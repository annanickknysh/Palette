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
  furniture: "Мебель",
  textile: "Текстиль",
  accent: "Акцент",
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
