/** Ввод цвета не числами Lab: HEX или код из личного справочника. */
import type { Lab, PaletteSystem } from "../model/types.js";
import { hexToLab } from "./lab.js";

/** «#a1b2c3», «A1B2C3», «#abc» → Lab; всё остальное — null. */
export function parseHex(text: string): { hex: string; lab: Lab } | null {
  const clean = text.trim().replace(/^#/, "");
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return null;
  const full = clean.length === 3 ? clean.replace(/./g, "$&$&") : clean;
  const lab = hexToLab(`#${full}`);
  // Два знака: при обратном пересчёте получается тот же HEX.
  const round = (v: number): number => Math.round(v * 100) / 100 || 0;
  return { hex: `#${full.toUpperCase()}`, lab: { L: round(lab.L), a: round(lab.a), b: round(lab.b) } };
}

/** Коды сравниваем без пробелов и регистра; у NCS не важны «NCS» и «S». */
export function codeKey(system: PaletteSystem, code: string): string {
  const key = code.toUpperCase().replace(/\s+/g, "");
  return system === "AnnaN" ? key.replace(/^NCS/, "").replace(/^S(?=\d)/, "") : key;
}

/** Точное совпадение первым, затем коды и названия, начинающиеся с запроса. */
export function findByCode<T extends { system: string; code: string; name?: string }>(
  palette: readonly T[],
  system: PaletteSystem,
  query: string,
  limit = 6,
): T[] {
  const wanted = codeKey(system, query);
  if (wanted.length < 2) return [];
  const rank = (row: T): number => {
    const key = codeKey(system, row.code);
    if (key === wanted) return 0;
    if (key.startsWith(wanted)) return 1;
    return row.name?.toUpperCase().replace(/\s+/g, "").startsWith(wanted) ? 2 : 3;
  };
  return palette
    .filter((row) => row.system === system && rank(row) < 3)
    .sort((x, y) => rank(x) - rank(y) || x.code.localeCompare(y.code, "ru"))
    .slice(0, limit);
}
